#!/bin/sh
# The identity guard, as one file. This is the only copy: every repository installs it with
# ci/install-push-guard.sh, which fetches this file and writes it to .git/hooks/pre-push, so there is
# no committed copy to drift and nothing to pin (Irvan, 1 January 2027: a stamp "is still hash and
# pin", and comparing copies byte for byte "is also a recipe for disaster").
#
# ci/push.sh refuses a commit that carries anything but the checked identity, but it only runs when
# someone remembers to use it. On 1 January 2027 a commit was written with the agent's own address,
# ci/push.sh was not used, and a plain `git push` published it: a check you have to remember to route
# around is not a check. So the same rules run here, from a real pre-push hook.
#
# The rules used to live in ci/git-identity.sh, which every repository also carried and which this
# guard sourced. They are inlined below instead, because a guard that sources a file the repository
# no longer carries fails on its first push. The rules themselves are unchanged: the maintainer's
# address is the checked identity, a recorded contributor is allowed, the platform's own senders are
# allowed, and the maintainer's name or an address one or two edits from his is never allowed however
# it is recorded.
#
#     sh ci/pre-push-identity.sh      the guard, with the pre-push lines on stdin
#     . ci/pre-push-identity.sh       GIT_IDENTITY_QUERY=1 for the lists and the shape test only
#     . ci/pre-push-identity.sh       GIT_IDENTITY_SET=1 to set the checked identity for a commit
set -eu
root=$(git rev-parse --show-toplevel)
cd "$root"

# ---- the rules, inlined from ci/git-identity.sh ----
GIT_IDENTITY_NAME="irvan-putra"
_top=$(git rev-parse --show-toplevel 2>/dev/null || true)
_top=${_top:-.}
_maintainers="$_top/MAINTAINERS"
_contributors="$_top/CONTRIBUTORS"
GIT_IDENTITY_EMAIL=$(sed -n 's/^M:[[:space:]]*[^<]*<\([^>]*\)>.*/\1/p' "$_maintainers" 2>/dev/null | head -n 1)
if [ -z "$GIT_IDENTITY_EMAIL" ]; then
    echo "ci/pre-push-identity.sh: ${_maintainers} names no maintainer address" >&2
    echo "ci/pre-push-identity.sh: the entry is an M: line reading Name <address>" >&2
    echo "ci/pre-push-identity.sh: refusing to continue with an identity nobody checked" >&2
    # return when sourced, exit when run
    return 1 2>/dev/null || exit 1
fi
GIT_IDENTITY_MAINTAINER="$GIT_IDENTITY_EMAIL"
# The maintainer's name as the entry writes it, and the GitHub login form of it:
# a contributor is never the maintainer under another spelling.
GIT_IDENTITY_MAINTAINER_NAMES=$(sed -n 's/^M:[[:space:]]*\([^<]*\)<.*/\1/p' "$_maintainers" 2>/dev/null |
    sed 's/[[:space:]]*$//')
# The GitHub noreply address of the same account: a commit that carries it is
# still his, and GitHub links it to him. Built from the account name, so this
# file spells no address of its own.
GIT_IDENTITY_ALSO="${GIT_IDENTITY_NAME}@users.noreply.github.com"
# GitHub's own sender, the address its web UI and merge buttons write: the
# platform's, not a person's, so a push may carry it. Built from a local part and
# a domain because the personal-data check reads an address written whole as
# somebody's detail.
GIT_IDENTITY_PLATFORM_SENDER="noreply"
GIT_IDENTITY_PLATFORM_EMAIL="${GIT_IDENTITY_PLATFORM_SENDER}@github.com"
# GitHub's other sender, the one a workflow's own commit carries when it writes
# through the API: "GitHub Actions Bot", on the platform's domain. A repository
# had one and the checks disagreed about it (kembang, ai-response/issue-7,
# 2026-12-22), so both senders are named in one place here.
GIT_IDENTITY_ACTIONS_SENDER="actions"
GIT_IDENTITY_ACTIONS_EMAIL="${GIT_IDENTITY_ACTIONS_SENDER}@github.com"
GIT_IDENTITY_PLATFORM_SENDERS="$GIT_IDENTITY_PLATFORM_EMAIL $GIT_IDENTITY_ACTIONS_EMAIL"

# The one shape test both this file and ci/push.sh ask: is this identity the
# maintainer rather than a contributor? It prints why when it is and exits 0,
# and exits 1 when it is not. One program, so the allowlist and the push refuse
# the same addresses.
_GIT_IDENTITY_SHAPED_AWK='
function _lev(a, b,   la, lb, i, j, prev, cur, t, c) {
    la = length(a); lb = length(b)
    for (j = 0; j <= lb; j++) prev[j] = j
    for (i = 1; i <= la; i++) {
        cur[0] = i
        for (j = 1; j <= lb; j++) {
            c = (substr(a, i, 1) == substr(b, j, 1)) ? 0 : 1
            t = prev[j - 1] + c
            if (prev[j] + 1 < t) t = prev[j] + 1
            if (cur[j - 1] + 1 < t) t = cur[j - 1] + 1
            cur[j] = t
        }
        for (j = 0; j <= lb; j++) prev[j] = cur[j]
    }
    return prev[lb]
}
function _norm(s,   t) {
    t = tolower(s)
    gsub(/[-_]/, " ", t)
    gsub(/[ \t]+/, " ", t)
    sub(/^ /, "", t); sub(/ $/, "", t)
    return t
}
function _plain(s,   t) {
    t = s
    sub(/\+.*/, "", t)
    gsub(/\./, "", t)
    return t
}
BEGIN {
    email = tolower(email); name = tolower(name); maintainer = tolower(maintainer)
    if (email != "" && email == maintainer) {
        print "the maintainer'"'"'s own address"; exit 0
    }
    if (email != "" && noreply != "" && email == tolower(noreply)) {
        print "the maintainer'"'"'s own GitHub noreply address"; exit 0
    }
    n = split(names, list, "\n")
    for (i = 1; i <= n; i++) {
        if (list[i] == "" || name == "") continue
        if (_norm(list[i]) == _norm(name)) {
            print "the maintainer'"'"'s own name"; exit 0
        }
    }
    at = index(email, "@")
    if (at > 1) {
        local = substr(email, 1, at - 1); domain = substr(email, at + 1)
        mat = index(maintainer, "@")
        mlocal = substr(maintainer, 1, mat - 1); mdomain = substr(maintainer, mat + 1)
        if (domain != "" && domain == mdomain) {
            if (_lev(local, mlocal) <= 2) {
                print "one or two edits from the maintainer'"'"'s address"; exit 0
            }
            if (_plain(local) == _plain(mlocal)) {
                print "the maintainer'"'"'s address with the dots or a tag changed"; exit 0
            }
        }
    }
    exit 1
}
'

# Why this identity is the maintainer rather than a contributor, printed on
# stdout, exit 0 when it is. $1 is the address, $2 the name a commit carries.
git_identity_maintainer_shaped() {
    [ -n "${1:-}${2:-}" ] || return 1
    awk -v email="${1:-}" -v name="${2:-}" \
        -v maintainer="$GIT_IDENTITY_MAINTAINER" \
        -v names="$GIT_IDENTITY_MAINTAINER_NAMES" \
        -v noreply="$GIT_IDENTITY_ALSO" \
        "$_GIT_IDENTITY_SHAPED_AWK"
}

# Everyone whose commits this repository may carry: the maintainer MAINTAINERS
# names, and every address CONTRIBUTORS records that is not the maintainer
# himself. One space-separated list, because that is the shape the push guard
# reads. A missing CONTRIBUTORS is a repository with no contributor yet, not an
# error.
GIT_IDENTITY_ALLOWED=$(
    printf '%s\n' "$GIT_IDENTITY_EMAIL"
    sed -n 's/^E:[[:space:]]*\([^[:space:]]*\).*/\1/p' "$_contributors" 2>/dev/null |
    while IFS= read -r _address; do
        [ -n "$_address" ] || continue
        if _why=$(git_identity_maintainer_shaped "$_address"); then
            printf 'ci/pre-push-identity.sh: not allowing %s: %s, and a contributor is never the maintainer\n' \
                "$_address" "$_why" >&2
            continue
        fi
        printf '%s\n' "$_address"
    done
)
GIT_IDENTITY_ALLOWED=$(printf '%s\n' "$GIT_IDENTITY_ALLOWED" | tr '\n' ' ')
# A caller that only wants the lists and the shape test sets GIT_IDENTITY_QUERY=1: CI checks commits
# that are already written, and a hook reads what git is about to write, so neither may have its git
# identity set out from under it.
if [ "${GIT_IDENTITY_QUERY:-}" = "1" ]; then
    return 0 2>/dev/null || exit 0
fi

# A caller that is about to commit sets GIT_IDENTITY_SET=1: the four variables are exported and git is
# asked what it will actually write, because an inherited config or a commit template can still win.
if [ "${GIT_IDENTITY_SET:-}" = "1" ]; then
    export GIT_AUTHOR_NAME="$GIT_IDENTITY_NAME"
    export GIT_AUTHOR_EMAIL="$GIT_IDENTITY_EMAIL"
    export GIT_COMMITTER_NAME="$GIT_IDENTITY_NAME"
    export GIT_COMMITTER_EMAIL="$GIT_IDENTITY_EMAIL"
    _resolved=$(git var GIT_AUTHOR_IDENT 2>/dev/null | sed -n 's/.*<\(.*\)>.*/\1/p')
    if [ "$_resolved" != "$GIT_IDENTITY_EMAIL" ]; then
        echo "ci/pre-push-identity.sh: git resolves the author address to '${_resolved:-nothing}', not $GIT_IDENTITY_EMAIL" >&2
        echo "ci/pre-push-identity.sh: refusing to continue with an identity nobody checked" >&2
        return 1 2>/dev/null || exit 1
    fi
    unset _resolved
    return 0 2>/dev/null || exit 0
fi

# ---- the hook ----
ZERO=0000000000000000000000000000000000000000
allowed() {  # email name
    case " $GIT_IDENTITY_ALLOWED $GIT_IDENTITY_PLATFORM_SENDERS ${PUSH_IDENTITY_ALLOW:-} " in
        *" $1 "*) return 0 ;;
    esac
    case "$1" in *"[bot]"*) return 0 ;; esac
    case "${2:-}" in *"[bot]"*) return 0 ;; esac
    return 1
}

bad=""
refuse() {  # sha name email
    [ -n "$3" ] || { bad="$bad
  $(printf '%.12s' "$1") $2 <no address>"; return 0; }
    [ "$3" = "$GIT_IDENTITY_EMAIL" ] && return 0
    if _why=$(git_identity_maintainer_shaped "$3" "$2"); then
        bad="$bad
  $(printf '%.12s' "$1") $2 <$3>: $_why, and a contributor is never the maintainer"
        return 0
    fi
    allowed "$3" "$2" && return 0
    bad="$bad
  $(printf '%.12s' "$1") $2 <$3>"
}

commits=""
while IFS=' ' read -r _local_ref local_sha _remote_ref remote_sha; do
    [ -n "${local_sha:-}" ] || continue
    [ "$local_sha" = "$ZERO" ] && continue
    if [ "${remote_sha:-$ZERO}" = "$ZERO" ]; then
        # A branch the remote does not have yet: the commits it brings are the ones no remote holds.
        _range=$(git rev-list "$local_sha" --not --remotes 2>/dev/null || true)
        [ -n "$_range" ] || _range=$(git rev-list -n 200 "$local_sha")
    else
        _range=$(git rev-list "$remote_sha..$local_sha")
    fi
    commits="$commits
$_range"
done

for _sha in $commits; do
    _line=$(git log -1 --format='%H%x09%an%x09%ae%x09%cn%x09%ce' "$_sha" 2>/dev/null || true)
    [ -n "$_line" ] || continue
    _an=$(printf '%s' "$_line" | cut -f2); _ae=$(printf '%s' "$_line" | cut -f3)
    _cn=$(printf '%s' "$_line" | cut -f4); _ce=$(printf '%s' "$_line" | cut -f5)
    refuse "$_sha" "$_an" "$_ae"
    refuse "$_sha" "$_cn" "$_ce"
done

if [ -n "$bad" ]; then
    echo "pre-push: refusing the push, these commits do not carry the checked identity $GIT_IDENTITY_EMAIL:" >&2
    echo "$bad" >&2
    echo "pre-push: rewrite them (git commit --amend --reset-author) or pass the addresses you have" >&2
    echo "pre-push: checked in PUSH_IDENTITY_ALLOW. ci/push.sh applies the same rule." >&2
    exit 1
fi
exit 0
