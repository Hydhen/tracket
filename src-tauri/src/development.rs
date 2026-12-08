//! What Jira's development panel knows about a ticket: the branches and pull requests (merge requests) that the
//! connected tool (GitLab, GitHub, Bitbucket…) has reported for it.
//!
//! This is Jira's `dev-status` API. It isn't documented and takes the numeric id of the issue, not its key, but it is
//! what the panel of the ticket in Jira itself reads. It takes two steps: the summary says which tools have something
//! for the ticket, then the detail is read from each of them, once for the pull requests and once for the branches.

use std::collections::HashMap;

use reqwest::Url;
use serde::{Deserialize, Serialize};

use crate::auth::{Credentials, load_credentials};
use crate::error::{AppError, Result};
use crate::jira::ensure_ok;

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

#[derive(Serialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum PullRequestState {
    Open,
    Merged,
    Declined,
    Draft,
    Unknown,
}

impl PullRequestState {
    /// Tools don't agree on the words: GitLab for Jira says `OPEN`, `MERGED` and `DECLINED`, others `CLOSED` or
    /// `SUPERSEDED` for a request that was given up.
    fn parse(status: Option<&str>) -> Self {
        match status.map(|s| s.trim().to_ascii_uppercase()).as_deref() {
            Some("OPEN") => Self::Open,
            Some("MERGED") => Self::Merged,
            Some("DECLINED" | "CLOSED" | "SUPERSEDED") => Self::Declined,
            Some("DRAFT") => Self::Draft,
            _ => Self::Unknown,
        }
    }

    /// Open ones first: they are what is still to do
    fn rank(self) -> u8 {
        match self {
            Self::Open | Self::Draft => 0,
            Self::Merged => 1,
            Self::Declined => 2,
            Self::Unknown => 3,
        }
    }
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PullRequest {
    /// Its number in the tool, e.g. `#12`
    pub id: String,
    pub title: String,
    pub state: PullRequestState,
    pub url: Option<String>,
    pub source_branch: Option<String>,
    pub destination_branch: Option<String>,
    pub author: Option<String>,
    /// ISO 8601
    pub updated: Option<String>,
    pub repository: Option<String>,
    /// The tool it comes from, e.g. `GitLab`
    pub provider: String,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Branch {
    pub name: String,
    pub url: Option<String>,
    pub repository: Option<String>,
    /// Where the tool starts a pull request from this branch
    pub create_pull_request_url: Option<String>,
    pub provider: String,
}

#[derive(Serialize, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Development {
    pub pull_requests: Vec<PullRequest>,
    pub branches: Vec<Branch>,
}

// What the summary says: for each kind of thing, how many each tool has

#[derive(Deserialize, Default)]
struct SummaryResponse {
    #[serde(default)]
    summary: SummaryKinds,
}

#[derive(Deserialize, Default)]
struct SummaryKinds {
    #[serde(default)]
    pullrequest: SummaryKind,
    #[serde(default)]
    branch: SummaryKind,
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct SummaryKind {
    #[serde(default)]
    by_instance_type: HashMap<String, SummaryCount>,
}

#[derive(Deserialize, Default)]
struct SummaryCount {
    #[serde(default)]
    count: u32,
}

/// One tool to ask, and for what
#[derive(Debug, PartialEq)]
struct Query {
    application_type: String,
    pull_requests: bool,
    branches: bool,
}

fn queries(summary: &SummaryKinds) -> Vec<Query> {
    let has = |kind: &SummaryKind, tool: &str| kind.by_instance_type.get(tool).is_some_and(|c| c.count > 0);
    let mut tools: Vec<&String> = summary
        .pullrequest
        .by_instance_type
        .keys()
        .chain(summary.branch.by_instance_type.keys())
        .collect();
    tools.sort();
    tools.dedup();
    tools
        .into_iter()
        .map(|tool| Query {
            application_type: tool.clone(),
            pull_requests: has(&summary.pullrequest, tool),
            branches: has(&summary.branch, tool),
        })
        .filter(|q| q.pull_requests || q.branches)
        .collect()
}

// What the detail says

#[derive(Deserialize, Default)]
struct DetailResponse {
    #[serde(default)]
    detail: Vec<DetailEntry>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct DetailEntry {
    #[serde(default)]
    branches: Vec<RawBranch>,
    #[serde(default)]
    pull_requests: Vec<RawPullRequest>,
    #[serde(rename = "_instance")]
    instance: Option<RawInstance>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawInstance {
    name: Option<String>,
    type_name: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawBranch {
    #[serde(default)]
    name: String,
    url: Option<String>,
    create_pull_request_url: Option<String>,
    repository: Option<RawRepository>,
}

#[derive(Deserialize)]
struct RawRepository {
    name: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawPullRequest {
    id: Option<String>,
    #[serde(default)]
    name: String,
    status: Option<String>,
    url: Option<String>,
    last_update: Option<String>,
    author: Option<RawAuthor>,
    source: Option<RawRef>,
    destination: Option<RawRef>,
    repository_name: Option<String>,
}

#[derive(Deserialize)]
struct RawAuthor {
    name: Option<String>,
}

#[derive(Deserialize)]
struct RawRef {
    branch: Option<String>,
}

fn not_blank(text: Option<String>) -> Option<String> {
    text.filter(|t| !t.trim().is_empty())
}

/// Adds what one tool reported to `into`. `tool` names the tool when it doesn't name itself.
fn collect(response: DetailResponse, tool: &str, into: &mut Development) {
    for entry in response.detail {
        let provider = entry
            .instance
            .and_then(|i| not_blank(i.name).or(not_blank(i.type_name)))
            .unwrap_or_else(|| tool.to_string());
        for pr in entry.pull_requests {
            into.pull_requests.push(PullRequest {
                id: pr.id.unwrap_or_default(),
                title: pr.name,
                state: PullRequestState::parse(pr.status.as_deref()),
                url: not_blank(pr.url),
                source_branch: pr.source.and_then(|r| not_blank(r.branch)),
                destination_branch: pr.destination.and_then(|r| not_blank(r.branch)),
                author: pr.author.and_then(|a| not_blank(a.name)),
                updated: not_blank(pr.last_update),
                repository: not_blank(pr.repository_name),
                provider: provider.clone(),
            });
        }
        for branch in entry.branches.into_iter().filter(|b| !b.name.is_empty()) {
            into.branches.push(Branch {
                name: branch.name,
                url: not_blank(branch.url),
                repository: branch.repository.and_then(|r| not_blank(r.name)),
                create_pull_request_url: not_blank(branch.create_pull_request_url),
                provider: provider.clone(),
            });
        }
    }
}

/// The numeric id ends up in a query string: digits only.
fn validate_issue_id(id: &str) -> Result<()> {
    if id.is_empty() || !id.chars().all(|c| c.is_ascii_digit()) {
        return Err(AppError::new("invalidQuery", "Invalid issue id"));
    }
    Ok(())
}

/// The branches and pull requests that the development panel of the ticket lists. Nothing when Jira has no tool
/// connected, or doesn't answer for this ticket.
#[tauri::command]
pub async fn get_development(http: tauri::State<'_, reqwest::Client>, issue_id: String) -> Result<Development> {
    validate_issue_id(&issue_id)?;
    let credentials =
        load_credentials()?.ok_or_else(|| AppError::new("invalidCredentials", "You're not signed in"))?;

    let summary: SummaryResponse = match get(
        &http,
        &credentials,
        url(&credentials, "/rest/dev-status/latest/issue/summary", &[("issueId", &issue_id)])?,
    )
    .await
    {
        Ok(summary) => summary,
        // No development panel on this site
        Err(e) if e.kind == "notFound" => return Ok(Development::default()),
        Err(e) => return Err(e),
    };

    let mut development = Development::default();
    for query in queries(&summary.summary) {
        for (wanted, data_type) in [(query.pull_requests, "pullrequest"), (query.branches, "branch")] {
            if !wanted {
                continue;
            }
            let response: DetailResponse = get(
                &http,
                &credentials,
                url(
                    &credentials,
                    "/rest/dev-status/latest/issue/detail",
                    &[
                        ("issueId", &issue_id),
                        ("applicationType", &query.application_type),
                        ("dataType", data_type),
                    ],
                )?,
            )
            .await?;
            collect(response, &query.application_type, &mut development);
        }
    }

    // Open first, then the most recently touched
    development
        .pull_requests
        .sort_by(|a, b| a.state.rank().cmp(&b.state.rank()).then_with(|| b.updated.cmp(&a.updated)));
    Ok(development)
}

#[cfg(test)]
mod tests {
    use super::*;

    const SUMMARY: &str = r#"{
        "errors": [], "configErrors": [],
        "summary": {
            "pullrequest": {
                "overall": {"count": 2, "state": "MERGED", "open": false},
                "byInstanceType": {"GitLab": {"count": 2, "name": "GitLab"}}
            },
            "branch": {
                "overall": {"count": 1},
                "byInstanceType": {"GitLab": {"count": 1, "name": "GitLab"}, "github": {"count": 0}}
            },
            "build": {"overall": {"count": 0}, "byInstanceType": {}}
        }
    }"#;

    const DETAIL: &str = r##"{
        "errors": [],
        "detail": [{
            "branches": [{
                "name": "ES-1",
                "url": "https://gitlab.example/g/r/-/tree/ES-1",
                "createPullRequestUrl": "https://gitlab.example/g/r/-/merge_requests/new?x=1",
                "repository": {"name": "g/r", "url": "https://gitlab.example/g/r"}
            }],
            "pullRequests": [
                {"id": "#12", "name": "Fix it", "status": "MERGED", "url": "https://gitlab.example/g/r/-/merge_requests/12",
                 "lastUpdate": "2026-12-01T10:00:00.000+0000", "author": {"name": "Ada"},
                 "source": {"branch": "ES-1"}, "destination": {"branch": "develop"}, "commentCount": 3},
                {"id": "#13", "name": "Again", "status": "OPEN"}
            ],
            "_instance": {"name": "GitLab", "type": "gitlab", "typeName": "GitLab"}
        }]
    }"##;

    #[test]
    fn asks_only_the_tools_that_have_something() {
        let summary: SummaryResponse = serde_json::from_str(SUMMARY).unwrap();
        assert_eq!(
            queries(&summary.summary),
            vec![Query { application_type: "GitLab".into(), pull_requests: true, branches: true }]
        );
        let none: SummaryResponse = serde_json::from_str(r#"{"summary": {}}"#).unwrap();
        assert!(queries(&none.summary).is_empty());
    }

    #[test]
    fn reads_pull_requests_and_branches() {
        let mut development = Development::default();
        collect(serde_json::from_str(DETAIL).unwrap(), "gitlab", &mut development);

        assert_eq!(development.pull_requests.len(), 2);
        let merged = &development.pull_requests[0];
        assert_eq!(merged.state, PullRequestState::Merged);
        assert_eq!(merged.source_branch.as_deref(), Some("ES-1"));
        assert_eq!(merged.destination_branch.as_deref(), Some("develop"));
        assert_eq!(merged.author.as_deref(), Some("Ada"));
        assert_eq!(merged.provider, "GitLab");
        // Fields a tool leaves out are just empty
        assert_eq!(development.pull_requests[1].state, PullRequestState::Open);
        assert_eq!(development.pull_requests[1].url, None);

        assert_eq!(development.branches.len(), 1);
        assert_eq!(development.branches[0].repository.as_deref(), Some("g/r"));
    }

    #[test]
    fn falls_back_on_the_tool_asked_when_the_answer_doesnt_name_itself() {
        let mut development = Development::default();
        let response = r#"{"detail": [{"branches": [{"name": "b"}]}]}"#;
        collect(serde_json::from_str(response).unwrap(), "stash", &mut development);
        assert_eq!(development.branches[0].provider, "stash");
    }

    #[test]
    fn knows_the_words_of_the_tools() {
        for (status, state) in [
            (Some("open"), PullRequestState::Open),
            (Some("MERGED"), PullRequestState::Merged),
            (Some("DECLINED"), PullRequestState::Declined),
            (Some("CLOSED"), PullRequestState::Declined),
            (Some("DRAFT"), PullRequestState::Draft),
            (Some("???"), PullRequestState::Unknown),
            (None, PullRequestState::Unknown),
        ] {
            assert_eq!(PullRequestState::parse(status), state);
        }
    }

    #[test]
    fn the_issue_id_is_digits() {
        assert!(validate_issue_id("10042").is_ok());
        assert!(validate_issue_id("").is_err());
        assert!(validate_issue_id("1&x=2").is_err());
        assert!(validate_issue_id("ES-1").is_err());
    }
}
