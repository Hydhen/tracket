//! Making tickets, and what the views and the new-ticket dialog offer to pick from.
//!
//! Tickets are created through REST API v2, where the description is wiki markup text (as `edit.rs` writes it); API v3
//! would need the Atlassian Document Format.

use std::collections::{HashMap, HashSet};

use reqwest::Url;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};

use crate::auth::{Credentials, load_credentials};
use crate::detail::validate_key;
use crate::error::{AppError, Result};
use crate::jira::{ISSUE_FIELDS, IssueSummary, RawIssue, ensure_ok, summarize};
use crate::metadata::{EditField, FieldChange, RawField, edit_body, is_label, is_project_key, screen_fields};

/// Jira's own limit on a summary
const MAX_SUMMARY: usize = 255;
const MAX_LABELS: usize = 20;

fn credentials() -> Result<Credentials> {
    load_credentials()?.ok_or_else(|| AppError::new("invalidCredentials", "You're not signed in"))
}

fn url(credentials: &Credentials, path: &str, params: &[(&str, &str)]) -> Result<Url> {
    Url::parse_with_params(&format!("{}{path}", credentials.site), params)
        .map_err(|_| AppError::new("invalidQuery", "Invalid request"))
}

async fn get<T: for<'de> Deserialize<'de>>(http: &reqwest::Client, credentials: &Credentials, url: Url) -> Result<T> {
    let response = http
        .get(url)
        .basic_auth(&credentials.email, Some(&credentials.token))
        .send()
        .await
        .map_err(AppError::network)?;
    ensure_ok(response)
        .await?
        .json()
        .await
        .map_err(|e| AppError::new("unexpected", format!("Unreadable response from Jira: {e}")))
}

fn is_numeric_id(s: &str) -> bool {
    !s.is_empty() && s.len() <= 20 && s.chars().all(|c| c.is_ascii_digit())
}

// ---------- Statuses and filters, for the views ----------

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct StatusOption {
    pub name: String,
    /// `new`, `indeterminate` or `done`
    pub category: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawStatus {
    name: String,
    status_category: RawCategory,
}

#[derive(Deserialize)]
struct RawCategory {
    key: String,
}

/// One per name (projects often each have their own "In Progress"), by category then name.
fn distinct_statuses(raw: Vec<RawStatus>) -> Vec<StatusOption> {
    let order = |c: &str| match c {
        "new" => 0,
        "indeterminate" => 1,
        "done" => 2,
        _ => 3,
    };
    let mut seen = HashSet::new();
    let mut statuses: Vec<StatusOption> = raw
        .into_iter()
        .filter(|s| seen.insert(s.name.to_lowercase()))
        .map(|s| StatusOption { name: s.name, category: s.status_category.key })
        .collect();
    statuses.sort_by(|a, b| order(&a.category).cmp(&order(&b.category)).then_with(|| a.name.cmp(&b.name)));
    statuses
}

/// Every status the site's workflows use, once per name.
#[tauri::command]
pub async fn list_statuses(http: tauri::State<'_, reqwest::Client>) -> Result<Vec<StatusOption>> {
    let credentials = credentials()?;
    let raw: Vec<RawStatus> = get(&http, &credentials, url(&credentials, "/rest/api/3/status", &[])?).await?;
    Ok(distinct_statuses(raw))
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedFilter {
    pub name: String,
    pub jql: String,
}

/// The Jira filters the user starred, with their JQL: a view can start from one.
#[tauri::command]
pub async fn list_filters(http: tauri::State<'_, reqwest::Client>) -> Result<Vec<SavedFilter>> {
    let credentials = credentials()?;
    let raw: Vec<Value> =
        get(&http, &credentials, url(&credentials, "/rest/api/3/filter/favourite", &[("expand", "jql")])?).await?;
    Ok(raw
        .into_iter()
        .filter_map(|f| {
            Some(SavedFilter { name: f.get("name")?.as_str()?.to_string(), jql: f.get("jql")?.as_str()?.to_string() })
        })
        .collect())
}

// ---------- Creating a ticket ----------

#[derive(Serialize, Deserialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CreateType {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub subtask: bool,
    #[serde(default)]
    pub icon_url: Option<String>,
}

/// Jira has answered with `issueTypes` or `values`, and `fields` or `values`, depending on the version
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct TypesPage {
    #[serde(alias = "values", default)]
    issue_types: Vec<CreateType>,
}

#[derive(Deserialize)]
struct FieldsPage {
    #[serde(alias = "values", default)]
    fields: Vec<RawCreateField>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawCreateField {
    field_id: String,
    /// The values a field like the priority can take
    #[serde(default)]
    allowed_values: Vec<Value>,
}

/// What the type's create screen has: its fields, and the priorities it accepts (empty: any)
#[derive(Default)]
struct Screen {
    fields: HashSet<String>,
    priorities: Vec<String>,
}

impl From<FieldsPage> for Screen {
    fn from(page: FieldsPage) -> Self {
        let mut screen = Screen::default();
        for f in page.fields {
            if f.field_id == "priority" {
                screen.priorities =
                    f.allowed_values.iter().filter_map(|v| v.get("name")?.as_str().map(str::to_string)).collect();
            }
            screen.fields.insert(f.field_id);
        }
        screen
    }
}

/// The types of ticket the user can create in the project (sub-task types included, marked so).
#[tauri::command]
pub async fn get_create_types(http: tauri::State<'_, reqwest::Client>, project_key: String) -> Result<Vec<CreateType>> {
    if !is_project_key(&project_key) {
        return Err(AppError::new("invalidQuery", "Invalid project key"));
    }
    let credentials = credentials()?;
    let page: TypesPage = get(
        &http,
        &credentials,
        url(&credentials, &format!("/rest/api/3/issue/createmeta/{project_key}/issuetypes"), &[("maxResults", "50")])?,
    )
    .await?;
    Ok(page.issue_types)
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct NewIssue {
    pub project_key: String,
    pub issue_type_id: String,
    pub summary: String,
    /// Wiki markup; blank for none
    #[serde(default)]
    pub description: String,
    /// A priority's name, e.g. "High"
    #[serde(default)]
    pub priority: Option<String>,
    #[serde(default)]
    pub labels: Vec<String>,
    /// For a sub-task
    #[serde(default)]
    pub parent_key: Option<String>,
    /// The other fields the project's create screen insists on (a custom field, say), see `get_create_extras`
    #[serde(default)]
    pub fields: Vec<FieldChange>,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Created {
    pub key: String,
    pub url: String,
    /// Fields that were filled in but that the project's create screen doesn't have: left out rather than refused
    pub dropped: Vec<String>,
}

fn check(issue: &NewIssue) -> Result<()> {
    let invalid = |why: &str| Err(AppError::new("invalidQuery", why.to_string()));
    if !is_project_key(&issue.project_key) {
        return invalid("Invalid project key");
    }
    if !is_numeric_id(&issue.issue_type_id) {
        return invalid("Invalid ticket type");
    }
    let summary = issue.summary.trim();
    if summary.is_empty() {
        return invalid("The ticket needs a summary");
    }
    if summary.chars().count() > MAX_SUMMARY || summary.contains('\n') {
        return invalid("The summary is one line of at most 255 characters");
    }
    if issue.labels.len() > MAX_LABELS || !issue.labels.iter().all(|l| is_label(l)) {
        return invalid("Labels are single words");
    }
    if let Some(p) = &issue.priority
        && (p.trim().is_empty() || p.len() > 60)
    {
        return invalid("Invalid priority");
    }
    if let Some(parent) = &issue.parent_key {
        validate_key(parent)?;
    }
    extra_fields(&issue.fields)?;
    Ok(())
}

/// What the dialog has its own inputs for (or that Jira fills in): never taken from the extra fields
const OWN_FIELDS: &[&str] = &[
    "project", "issuetype", "summary", "description", "priority", "labels", "parent", "reporter", "comment", "worklog",
    "attachment", "issuelinks", "timetracking",
];

/// The extra fields as a new ticket takes them: all in `fields`, the lists whole (an edit adds to what is there).
fn extra_fields(changes: &[FieldChange]) -> Result<Map<String, Value>> {
    if changes.is_empty() {
        return Ok(Map::new());
    }
    let body = edit_body(changes)?;
    let mut fields = match body.get("fields") {
        Some(Value::Object(f)) => f.clone(),
        _ => Map::new(),
    };
    if let Some(Value::Object(update)) = body.get("update") {
        for (key, operations) in update {
            let values: Vec<Value> =
                operations.as_array().into_iter().flatten().filter_map(|op| op.get("add").cloned()).collect();
            if !values.is_empty() {
                fields.insert(key.clone(), Value::Array(values));
            }
        }
    }
    fields.retain(|key, _| !OWN_FIELDS.contains(&key.as_str()));
    Ok(fields)
}

/// Adds the extra fields to the request, without ever replacing one the request already has.
fn with_extra_fields(mut body: Value, extra: Map<String, Value>) -> Value {
    if let Some(Value::Object(fields)) = body.get_mut("fields") {
        for (key, value) in extra {
            fields.entry(key).or_insert(value);
        }
    }
    body
}

/// The request's fields. Optional ones the type's create screen lacks (or a priority it doesn't have) are left out, and
/// named in the second value, rather than make Jira refuse the whole ticket.
fn create_body(issue: &NewIssue, screen: &Screen) -> (Value, Vec<String>) {
    let on_screen = &screen.fields;
    let mut fields = Map::new();
    let mut dropped = Vec::new();
    fields.insert("project".into(), json!({ "key": issue.project_key }));
    fields.insert("issuetype".into(), json!({ "id": issue.issue_type_id }));
    fields.insert("summary".into(), json!(issue.summary.trim()));
    let mut unknown_priority = false;
    let mut optional = |key: &str, name: &str, value: Value| {
        if on_screen.contains(key) {
            fields.insert(key.into(), value);
        } else {
            dropped.push(name.to_string());
        }
    };
    if !issue.description.trim().is_empty() {
        optional("description", "description", json!(issue.description));
    }
    if let Some(p) = issue.priority.as_deref() {
        // The priority Jira knows by that name, in its own case
        let known = if screen.priorities.is_empty() {
            Some(p.trim().to_string())
        } else {
            screen.priorities.iter().find(|n| n.eq_ignore_ascii_case(p.trim())).cloned()
        };
        match known {
            Some(name) => optional("priority", "priority", json!({ "name": name })),
            None => unknown_priority = true,
        }
    }
    if !issue.labels.is_empty() {
        optional("labels", "labels", json!(issue.labels));
    }
    if unknown_priority {
        dropped.push("priority".to_string());
    }
    // A sub-task can't be created without its parent: never left out
    if let Some(parent) = &issue.parent_key {
        fields.insert("parent".into(), json!({ "key": parent }));
    }
    (json!({ "fields": fields }), dropped)
}

async fn create_screen(http: &reqwest::Client, credentials: &Credentials, project_key: &str, type_id: &str) -> Result<Screen> {
    let page: FieldsPage = get(
        http,
        credentials,
        url(
            credentials,
            &format!("/rest/api/3/issue/createmeta/{project_key}/issuetypes/{type_id}"),
            &[("maxResults", "200")],
        )?,
    )
    .await?;
    Ok(Screen::from(page))
}

/// The priorities a new ticket of that type can have, by name in the site's language (empty: no priority field).
#[tauri::command]
pub async fn get_create_priorities(
    http: tauri::State<'_, reqwest::Client>,
    project_key: String,
    issue_type_id: String,
) -> Result<Vec<String>> {
    if !is_project_key(&project_key) || !is_numeric_id(&issue_type_id) {
        return Err(AppError::new("invalidQuery", "Invalid project or ticket type"));
    }
    let credentials = credentials()?;
    Ok(create_screen(&http, &credentials, &project_key, &issue_type_id).await?.priorities)
}

/// What the create screen of a type insists on beyond the fields the dialog has (a custom field such as a team)
#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CreateExtras {
    /// To fill in, as editors to show
    pub required: Vec<EditField>,
    /// Names of required fields that can't be filled in here
    pub unsupported: Vec<String>,
}

/// A field of the create screen: Jira names it `fieldId` there, where its edit screen has it as a key
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ScreenField {
    field_id: String,
    #[serde(flatten)]
    field: RawField,
}

#[derive(Deserialize)]
struct ScreenPage {
    #[serde(alias = "values", default)]
    fields: Vec<ScreenField>,
}

fn extras_of(page: ScreenPage) -> CreateExtras {
    let fields: HashMap<String, RawField> = page
        .fields
        .into_iter()
        .filter(|f| !OWN_FIELDS.contains(&f.field_id.as_str()))
        .map(|f| (f.field_id, f.field))
        .collect();
    let screen = screen_fields(fields);
    CreateExtras { required: screen.required, unsupported: screen.unsupported }
}

/// The fields the type's create screen requires (no default) that the dialog doesn't have, so a project that insists
/// on a custom field can still be created in.
#[tauri::command]
pub async fn get_create_extras(
    http: tauri::State<'_, reqwest::Client>,
    project_key: String,
    issue_type_id: String,
) -> Result<CreateExtras> {
    if !is_project_key(&project_key) || !is_numeric_id(&issue_type_id) {
        return Err(AppError::new("invalidQuery", "Invalid project or ticket type"));
    }
    let credentials = credentials()?;
    let page: ScreenPage = get(
        &http,
        &credentials,
        url(
            &credentials,
            &format!("/rest/api/3/issue/createmeta/{project_key}/issuetypes/{issue_type_id}"),
            &[("maxResults", "200")],
        )?,
    )
    .await?;
    Ok(extras_of(page))
}

/// Creates the ticket; gives its key.
#[tauri::command]
pub async fn create_issue(http: tauri::State<'_, reqwest::Client>, issue: NewIssue) -> Result<Created> {
    check(&issue)?;
    let credentials = credentials()?;

    let screen = create_screen(&http, &credentials, &issue.project_key, &issue.issue_type_id).await?;
    let (body, dropped) = create_body(&issue, &screen);
    let body = with_extra_fields(body, extra_fields(&issue.fields)?);

    let response = http
        .post(format!("{}/rest/api/2/issue", credentials.site))
        .basic_auth(&credentials.email, Some(&credentials.token))
        .json(&body)
        .send()
        .await
        .map_err(AppError::network)?;
    let created: Value = ensure_ok(response)
        .await?
        .json()
        .await
        .map_err(|e| AppError::new("unexpected", format!("Unreadable response from Jira: {e}")))?;
    let key = created
        .get("key")
        .and_then(Value::as_str)
        .ok_or_else(|| AppError::new("unexpected", "Jira didn't say which ticket it created"))?
        .to_string();
    Ok(Created { url: format!("{}/browse/{key}", credentials.site), key, dropped })
}

/// One ticket as the lists show it, read directly rather than searched: Jira's search takes a moment to know a ticket
/// that was just created.
#[tauri::command]
pub async fn get_issue_summary(http: tauri::State<'_, reqwest::Client>, key: String) -> Result<IssueSummary> {
    validate_key(&key)?;
    let credentials = credentials()?;
    let fields = ISSUE_FIELDS.join(",");
    let raw: RawIssue =
        get(&http, &credentials, url(&credentials, &format!("/rest/api/3/issue/{key}"), &[("fields", &fields)])?).await?;
    Ok(summarize(raw, &credentials.site))
}

/// Links two tickets as related ("relates to").
#[tauri::command]
pub async fn link_issues(http: tauri::State<'_, reqwest::Client>, from: String, to: String) -> Result<()> {
    validate_key(&from)?;
    validate_key(&to)?;
    if from == to {
        return Err(AppError::new("invalidQuery", "A ticket can't be linked to itself"));
    }
    let credentials = credentials()?;
    let response = http
        .post(format!("{}/rest/api/3/issueLink", credentials.site))
        .basic_auth(&credentials.email, Some(&credentials.token))
        .json(&json!({ "type": { "name": "Relates" }, "inwardIssue": { "key": from }, "outwardIssue": { "key": to } }))
        .send()
        .await
        .map_err(AppError::network)?;
    ensure_ok(response).await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use std::collections::HashSet;

    use serde_json::json;

    use super::{
        FieldsPage, NewIssue, RawStatus, Screen, ScreenPage, TypesPage, check, create_body, distinct_statuses, extra_fields,
        extras_of, with_extra_fields,
    };
    use crate::metadata::FieldKind;

    fn screen(fields: &[&str], priorities: &[&str]) -> Screen {
        Screen {
            fields: fields.iter().map(|s| s.to_string()).collect::<HashSet<_>>(),
            priorities: priorities.iter().map(|s| s.to_string()).collect(),
        }
    }

    fn issue() -> NewIssue {
        serde_json::from_value(json!({
            "projectKey": "SIS", "issueTypeId": "10001", "summary": "  Scale idle tenants to zero  ",
            "description": "h3. Context\nIdle tenants", "priority": "High", "labels": ["keda", "autoscaling"]
        }))
        .unwrap()
    }

    #[test]
    fn keeps_one_status_per_name_in_category_order() {
        let raw: Vec<RawStatus> = serde_json::from_value(json!([
            { "name": "Done", "statusCategory": { "key": "done" } },
            { "name": "In Progress", "statusCategory": { "key": "indeterminate" } },
            { "name": "in progress", "statusCategory": { "key": "indeterminate" } },
            { "name": "To Do", "statusCategory": { "key": "new" } },
        ]))
        .unwrap();
        let names: Vec<_> = distinct_statuses(raw).into_iter().map(|s| s.name).collect();
        assert_eq!(names, ["To Do", "In Progress", "Done"]);
    }

    #[test]
    fn builds_the_create_request_with_what_the_screen_has() {
        let (body, dropped) = create_body(&issue(), &screen(&["summary", "description", "labels"], &[]));
        assert_eq!(
            body,
            json!({ "fields": {
                "project": { "key": "SIS" }, "issuetype": { "id": "10001" }, "summary": "Scale idle tenants to zero",
                "description": "h3. Context\nIdle tenants", "labels": ["keda", "autoscaling"]
            }})
        );
        assert_eq!(dropped, ["priority"]);
    }

    #[test]
    fn a_sub_task_keeps_its_parent() {
        let mut sub = issue();
        sub.parent_key = Some("SIS-245".into());
        let (body, _) = create_body(&sub, &screen(&[], &[]));
        assert_eq!(body["fields"]["parent"], json!({ "key": "SIS-245" }));
    }

    #[test]
    fn uses_a_priority_the_screen_offers() {
        let mut high = issue();
        high.priority = Some("high".into());
        let (body, dropped) = create_body(&high, &screen(&["priority"], &["Highest", "High", "Low"]));
        assert_eq!(body["fields"]["priority"], json!({ "name": "High" }));
        assert_eq!(dropped, ["description", "labels"]);
        let mut odd = issue();
        odd.priority = Some("P1".into());
        let (body, dropped) = create_body(&odd, &screen(&["priority"], &["High"]));
        assert!(body["fields"].get("priority").is_none());
        assert!(dropped.contains(&"priority".to_string()));
    }

    #[test]
    fn reads_the_priorities_of_the_screen() {
        let page: FieldsPage = serde_json::from_value(json!({ "fields": [
            { "fieldId": "summary" },
            { "fieldId": "priority", "allowedValues": [{ "id": "2", "name": "High" }, { "id": "3", "name": "Medium" }] }
        ]}))
        .unwrap();
        let screen = Screen::from(page);
        assert_eq!(screen.priorities, ["High", "Medium"]);
        assert!(screen.fields.contains("summary"));
    }

    #[test]
    fn refuses_what_jira_would() {
        assert!(check(&issue()).is_ok());
        let mut bad = issue();
        bad.summary = "  ".into();
        assert!(check(&bad).is_err());
        let mut bad = issue();
        bad.labels = vec!["two words".into()];
        assert!(check(&bad).is_err());
        let mut bad = issue();
        bad.issue_type_id = "../x".into();
        assert!(check(&bad).is_err());
        let mut bad = issue();
        bad.project_key = "sis".into();
        assert!(check(&bad).is_err());
    }

    #[test]
    fn asks_for_the_required_fields_the_dialog_has_no_input_for() {
        let page: ScreenPage = serde_json::from_value(json!({ "fields": [
            { "fieldId": "summary", "name": "Summary", "required": true, "schema": { "type": "string" } },
            { "fieldId": "reporter", "name": "Reporter", "required": true, "schema": { "type": "user" } },
            { "fieldId": "customfield_10050", "name": "Dev Team", "required": true, "operations": ["set"],
              "schema": { "type": "option", "custom": "com.atlassian.jira.plugin.system.customfieldtypes:select" },
              "allowedValues": [{ "id": "1", "value": "Platform" }, { "id": "2", "value": "Apps" }] },
            { "fieldId": "customfield_10051", "name": "Squad", "required": true, "hasDefaultValue": true,
              "schema": { "type": "option" }, "allowedValues": [{ "id": "3", "value": "A" }] },
            { "fieldId": "customfield_10052", "name": "Notes", "required": false, "schema": { "type": "string",
              "custom": "com.atlassian.jira.plugin.system.customfieldtypes:textfield" } },
            { "fieldId": "customfield_10053", "name": "Sprint goal", "required": true,
              "schema": { "type": "something-new" } }
        ]}))
        .unwrap();
        let extras = extras_of(page);
        assert_eq!(extras.required.len(), 1);
        assert_eq!(extras.required[0].key, "customfield_10050");
        assert_eq!(extras.required[0].name, "Dev Team");
        assert_eq!(extras.required[0].kind, FieldKind::Choice);
        assert_eq!(extras.required[0].choices.len(), 2);
        assert_eq!(extras.unsupported, ["Sprint goal"]);
    }

    #[test]
    fn sends_the_extra_fields_with_the_ticket_without_replacing_its_own() {
        let mut dev = issue();
        dev.fields = serde_json::from_value(json!([
            { "key": "customfield_10050", "op": "setChoice", "id": "1" },
            { "key": "customfield_10060", "op": "modify", "items": "choices", "add": ["7", "8"], "remove": [] },
            { "key": "summary", "op": "setText", "text": "Something else" }
        ]))
        .unwrap();
        let extra = extra_fields(&dev.fields).unwrap();
        assert_eq!(extra["customfield_10050"], json!({ "id": "1" }));
        assert_eq!(extra["customfield_10060"], json!([{ "id": "7" }, { "id": "8" }]));
        assert!(!extra.contains_key("summary"));
        let (body, _) = create_body(&dev, &screen(&["summary"], &[]));
        let body = with_extra_fields(body, extra);
        assert_eq!(body["fields"]["summary"], json!("Scale idle tenants to zero"));
        assert_eq!(body["fields"]["customfield_10050"], json!({ "id": "1" }));
    }

    #[test]
    fn refuses_an_extra_field_that_is_not_a_field_key() {
        let mut bad = issue();
        bad.fields = serde_json::from_value(json!([{ "key": "a b", "op": "setText", "text": "x" }])).unwrap();
        assert!(check(&bad).is_err());
    }

    #[test]
    fn reads_both_shapes_of_create_meta() {
        let a: TypesPage = serde_json::from_value(json!({ "issueTypes": [{ "id": "1", "name": "Story", "subtask": false }] })).unwrap();
        let b: TypesPage = serde_json::from_value(json!({ "values": [{ "id": "2", "name": "Sub-task", "subtask": true }] })).unwrap();
        assert_eq!(a.issue_types[0].name, "Story");
        assert!(b.issue_types[0].subtask);
        let f: FieldsPage = serde_json::from_value(json!({ "fields": [{ "fieldId": "summary" }] })).unwrap();
        assert_eq!(f.fields[0].field_id, "summary");
    }
}
