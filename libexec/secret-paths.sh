#!/usr/bin/env bash
# Sourced by bin/quorum-secrets and hooks/secret-guard.sh: the one test of whether a path names a credential file.
# The guard checks every word a reading command gets, and a function costs no process where `quorum-secrets path`
# cost one per word. Not run on its own.
#
# is_secret_path PATH   exit 0 if PATH names a credential file, else 1 (an empty PATH is not one). The list is in
#                       bin/quorum-secrets's header.
# Bash 3.2 compatible.

is_secret_path() {
  local p=${1//\\//}  # on Windows a path may have backslashes
  local name=${p##*/}
  case "$name" in
    .env.example|.env.sample|.env.template|.env.dist|.env.defaults|.env.schema|*.pub) return 1 ;;
    .env|.env.*|*.pem|*.key|*.p12|*.pfx|id_rsa|id_rsa.*|id_ed25519|id_ed25519.*|id_ecdsa|id_ecdsa.*|id_dsa) return 0 ;;
    .npmrc|.pypirc|.netrc|.git-credentials|*credentials*.json|service-account*.json) return 0 ;;
    credentials) case "$p" in *.aws/credentials|credentials) return 0 ;; esac ;;
  esac
  return 1
}
