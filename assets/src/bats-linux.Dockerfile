# The Linux image assets/src/bats-linux.sh runs the bats suite in. It holds the tools only: the script streams the
# working tree in at each run. Changing this file builds a new image, tagged by this file's git hash.
FROM ubuntu:24.04
ENV DEBIAN_FRONTEND=noninteractive LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
# python3: 37 tests use it. locales: quorum-render-plan.bats sorts under en_US.UTF-8. gawk: mawk 1.3.4, Ubuntu's
# default awk, misses quorum-secrets' "possible secret" rule (a known bug, to fix on its own).
RUN apt-get update \
 && apt-get install -y --no-install-recommends bash jq git ca-certificates python3 nodejs npm shellcheck gawk locales \
 && sed -i 's/^# *en_US.UTF-8/en_US.UTF-8/' /etc/locale.gen && locale-gen \
 && rm -rf /var/lib/apt/lists/*
# The bats Windows contributors and CI's Windows jobs use (CONTRIBUTING.md).
RUN npm install -g bats@1.13.0 && npm cache clean --force
RUN git config --system user.name "bats-linux" && git config --system user.email "bats-linux@localhost" \
 && git config --system safe.directory '*' && git config --system init.defaultBranch main
WORKDIR /w
