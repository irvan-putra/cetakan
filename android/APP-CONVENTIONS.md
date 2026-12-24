# An app that ships, in the repo that serves its site

The demo apps under `android/` build debug APKs and stop there. This file is for the other
case: a repo that publishes a site and ships a real app. [tindak](https://github.com/irvan-putra/tindak)
is the reference; copy its shape rather than inventing one, and read this before the first
release rather than after it.

## One repo holds the site and the app

A GitHub Pages repository holds an APK the same way any repository does: Pages publishes a
folder on a push, and a release attaches a file to a tag. The two do not compete, and nothing
about Pages stops a repository from also building an Android app. So do not split the app into
its own repo, and do not say a Pages repo cannot hold an APK without opening one that does.

tindak's layout:

| Path                                                                                 | What it is                                                                                        |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `app/`, `build.gradle`, `settings.gradle`, `gradle.properties`, `gradlew`, `gradle/` | the Android project, at the repo root                                                             |
| `pages-base/`                                                                        | the site: `index.html`, `app.js`, `style.css`, `feed/index.txt`                                   |
| `tools/`                                                                             | the publisher (`encrypt_feed.py`, `publish_feed.py`), `version_icons.py`, `release/verify_apk.py` |
| `ci/upgrade_proof.sh`                                                                | the script the upgrade proof runs                                                                 |
| `.github/workflows/`                                                                 | the site deploy, the release, the patuh gate, the upgrade proof, the key backup                   |

This template keeps its site in `site/` and its demo apps under `android/`. The folder names are
the only difference, and either set works. What matters is that both live in one repo, and that
Pages publishes only the site.

## Identity

- `applicationId` and `namespace` are `com.vanipy.<app>`, and the app is named for its repo.
- The launcher label is that name in lowercase: `tindak`, not `Tindak`.
- One icon variant only, the most detailed one.
- The version is on the icon. Numbers only, no `v`, in a full-width strip across the bottom of
  the icon (tindak's strip covers 76% to 100% of the height), with the art and the numerals
  inside a 0.485 radius so a round mask does not clip them. `tools/version_icons.py` draws the
  strip from `versionName` at release time, so the badge cannot disagree with the APK it sits
  on: every density, the adaptive foreground, the round icon and the themed monochrome layer,
  with the numbers cut out of the strip.
- Minimum Android 8: `minSdk 26`. tindak builds with `compileSdk 34`, `targetSdk 34`, Java 17
  and Android Gradle Plugin 8.1.4. The demo apps here use AGP 8.5.2 and `minSdk 24`; a real app
  takes the app's own numbers, and 26 is the floor.

## Signing

The keystore exists in two places and nowhere else.

- **GitHub Actions secrets**, set by the owner on their own device: `KEYSTORE_BASE64` (base64 of
  the keystore file), `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`. Never in the repo, a
  workflow file, a log, an artifact or a message. The signing step decodes the keystore into
  `$RUNNER_TEMP`, passes the passwords by environment variable rather than argv, and deletes the
  file in a `trap ... EXIT`.
- **`cadang`**, encrypted: `.github/workflows/key-backup.yml` packs the keystore, its passwords
  and a short README into a tar, encrypts it with gpg symmetric AES-256 under the recovery
  password, restores the ciphertext once inside the same run to prove it opens, and commits it to
  the private `cadang` repo. The recovery password is in the vault. The job is safe to re-run,
  which is what makes it a backup rather than a copy.

No third copy: not in the repo, not in a release asset, not in a chat message. Lose the key and
the app can never be updated under its package name again.

## The release

`.github/workflows/release.yml`, manual only, two inputs: `version_name` (dotted numeric) and
`version_code` (an integer above the current one).

1. **The patuh gate runs first**, on the tree being released.
2. **Stamp before tagging.** The version is written into `app/build.gradle`, the badge is redrawn
   from it, and that commit lands before the tag, so every tag's source reproduces its binary.
   The input has to be above both the checked-in version and the latest published tag, and a
   re-run of the same version reuses the existing commit instead of stamping twice.
3. **Build unsigned, then sign** with `apksigner` from the newest build-tools.
4. **Verify the signed APK** before anything is published: package name, version, label, the
   signer against the previous release's, and the checksum. `tools/release/verify_apk.py` does
   that, and its output is logged rather than shipped.
5. **Publish a GitHub Release** with the APK as the asset, the tag on the stamp commit, and the
   notes from `docs/releases/<version>.md`.

What a release must not carry:

- a ZIP, or a renamed build directory: one APK behind a direct link, like
  `.../releases/download/v0.5.28/tindak-v0.5.28.apk`
- a `.sha256` file or a `SHA256SUMS` sidecar: GitHub already publishes each asset's digest
- an in-app self-updater: updates come from the release link, and an offline app does not take
  network permission just to look for one
- notes for other versions: a release describes only itself

Retention: the previous release stays until the next one passes the upgrade proof, then it is
deleted and its tag kept.

## The two gates

**patuh** (`irvan-putra/patuh`) is the family consistency check, pinned to a commit and moved for
every repo by one script. Three uses: the source gate on every push, the candidate-bytes check on
the built APK before it is published (the packaged badge has to read the stamped version), and
the live-release check on dispatch (tag, APK name, digest, gallery card).

**The upgrade proof** is `.github/workflows/upgrade-proof.yml` with `ci/upgrade_proof.sh`:
manual, on an emulator, downloading two published signed APKs (never a rebuild), checking each
against GitHub's asset digest and checking both carry the same signer, installing the old one,
letting it write its first-run data, installing the new one over it, and comparing every file
under `/data/data/<package>` before and after. A same-version install is a rehearsal and never
counts. A pass means the data the old release wrote by itself on first launch survived the
update; it does not prove that user content survived, and it is an emulator result, not a phone
result. Say both when reporting one.

## Before the first release

- [ ] `com.vanipy.<app>`, lowercase label, one icon variant, badge drawn from `versionName`.
- [ ] `minSdk 26`, and the app runs on a phone at that floor or above.
- [ ] Keystore made outside the repo, the four secrets set, `key-backup.yml` run once, and its
      restore check printed a SHA-256 fingerprint.
- [ ] `patuh-gate.yml` present (the template ships it) and green on the pushed tree.
- [ ] `.github/workflows/release.yml` adapted to this app: the `CHANGE` comments mark the
      Gradle project, the Gradle file the version is stamped in, the APK's filename, the package
      id and label the signed APK is checked against, and the notes path. The template's copy
      releases its demo app, and its patuh gate reports cetakan's inventory-only registry entry
      until this app is registered as `android-app`.
- [ ] `docs/releases/<version>.md` written before the run, because the release reads it.
- [ ] [`SOURCES.md`](../SOURCES.md) lists the links this app's subject came with.
- [ ] After publishing: the upgrade proof from the previous version, then delete the previous
      release and keep its tag.

Building an Android project on a bare box, with no SDK and no root, has its own traps:
[TOOLCHAIN.md](TOOLCHAIN.md). A feed only the app can read is [PAIRED-FEED.md](PAIRED-FEED.md).

## What the coverage gate counts

Each demo app has a JaCoCo gate at 100% of lines and branches over its own classes. The demo
`MainActivity` is deliberately not in that count: it is the sample the template hands over, its
own comment says "Replace it with your app", and every copy deletes it. Counting it would mean
every copy starts red on a screen it is about to throw away. `Greeting` and anything a copy adds
are counted, and a new class starts at its real number rather than disappearing into an average.
