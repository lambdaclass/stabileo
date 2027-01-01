#!/usr/bin/env bash
# Runs the evidence gate of the base branch on a pull request or on each pull request of a merge group.
# The gate, its path map and its policy are read from the base revision: a pull request does not judge itself.
#
#   evidence-ci.sh pr <base> <head> <number>
#   evidence-ci.sh queue <base> <head>
#
# Needs git with the full history, gh with GH_TOKEN and GH_REPO. Fails when it cannot read what it needs.
set -euo pipefail

mode=${1:?mode}; base=${2:?base}; head=${3:?head}
root=testing/code-differential
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

gate_of() {
  local rev=$1 dir=$2
  mkdir -p "$dir"
  for f in gate.py paths.json policy.json; do
    git cat-file -e "$rev:$root/tools/$f" 2>/dev/null || return 1
    git show "$rev:$root/tools/$f" > "$dir/$f"
  done
}

pr_data() {
  local number=$1 out=$2 pr commits reviews permissions login
  pr=$(gh api "repos/$GH_REPO/pulls/$number")
  commits=$(gh api --paginate "repos/$GH_REPO/pulls/$number/commits" --jq '.[] | [.author.login, .committer.login] | .[] | select(. != null)' | sort -u | jq -R . | jq -s .)
  reviews=$(gh api --paginate "repos/$GH_REPO/pulls/$number/reviews" --jq '.[] | {id, login: .user.login, type: .user.type, state, commit_id, submitted_at}' | jq -s .)
  permissions='{}'
  for login in $(jq -r '.[] | select(.state == "APPROVED") | .login' <<<"$reviews" | sort -u); do
    permissions=$(jq --arg l "$(tr '[:upper:]' '[:lower:]' <<<"$login")" --arg p "$(gh api "repos/$GH_REPO/collaborators/$login/permission" --jq .permission)" '. + {($l): $p}' <<<"$permissions")
  done
  jq -n --argjson pr "$pr" --argjson commits "$commits" --argjson reviews "$reviews" --argjson permissions "$permissions" \
    '{number: $pr.number, author: $pr.user.login, head: $pr.head.sha, commit_logins: $commits, reviews: $reviews, permissions: $permissions}' > "$out"
}

judge() {
  local from=$1 to=$2 number=$3
  if ! gate_of "$from" "$work/gate"; then
    echo "$from has no evidence gate yet; the pull request's own copy is not trusted to judge it."
    return 0
  fi
  pr_data "$number" "$work/pr-$number.json"
  CODE_DIFFERENTIAL_REPO=$PWD python3 -B -I "$work/gate/gate.py" --base "$from" --head "$to" --pr-file "$work/pr-$number.json"
}

case $mode in
  pr)
    judge "$base" "$head" "${4:?pull request number}"
    ;;
  queue)
    status=0
    for step in $(git rev-list --first-parent --reverse "$base..$head"); do
      number=$(git show -s --format=%s "$step" | sed -nE 's/^Merge pull request #([0-9]+) from .*/\1/p')
      merged=$(git rev-parse -q --verify "$step^2" || true)
      current=$({ [ -n "$number" ] && gh api "repos/$GH_REPO/pulls/$number" --jq .head.sha; } || true)
      if [ -z "$number" ] || [ -z "$merged" ] || [ "$current" != "$merged" ]; then
        echo "$step is not the merge queue's merge of a pull request's current head, so whose approval applies is unknown."
        exit 1
      fi
      echo "Pull request #$number:"
      judge "$step^1" "$merged" "$number" || status=1
    done
    exit "$status"
    ;;
  *)
    echo "usage: evidence-ci.sh pr <base> <head> <number> | queue <base> <head>" >&2
    exit 2
    ;;
esac
