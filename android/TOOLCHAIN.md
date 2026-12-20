# Building an Android project on a bare Linux box

Two things cost an hour each when setting up an Android build on a machine with no SDK and no
root. Both were hit while proving an instrumented test on a rented box; both are avoidable.

## The command-line tools zip

Not every download from Google's repository unpacks into the layout `sdkmanager` expects.

- `commandlinetools-linux-11076708_latest.zip` unpacked with a broken layout: `lib/` held source
  trees (`analytics-library/protos/src/main/proto/proto.jar` and so on) instead of the jars the
  launcher needs, so every `sdkmanager` call died with
  `Could not find or load main class com.android.sdklib.tool.sdkmanager.SdkManagerCli`.
- `commandlinetools-linux-9477386_latest.zip` from the same repository works. Its `lib/` holds
  `*-classpath.jar` files and the launcher runs.

Check after unpacking: `ls $ANDROID_HOME/cmdline-tools/latest/lib/*-classpath.jar` should list jars.

## Installing a platform inside a short call

`sdkmanager --install "platforms;android-35"` unpacks thousands of small files and does not finish
inside a two-minute command timeout; the process is killed mid-unzip and the next attempt starts
over, so it can loop forever.

The platform archive can be fetched and unpacked directly, which takes seconds:

    curl -fsSL -o platform-35_r02.zip https://dl.google.com/android/repository/platform-35_r02.zip
    unzip -q platform-35_r02.zip -x "android-35/data/*" -d "$ANDROID_HOME/platforms/"

The same pattern works for build-tools (`build-tools_r35-linux.zip`, unpacking to a directory that
must be renamed to the version number). A partial `build-tools/<version>` directory makes Gradle
fail with `Installed Build Tools revision X is corrupted`; deleting it is enough for AGP to use a
complete one.

## Two more, from the same hour

- Chaquopy's `installDebugPythonRequirements` needs a build Python matching the version in the
  project (3.12 for the projects here). Without it the build stops before compiling anything.
- `-x installDebugPythonRequirements` gets past that task but not past a missing LiteRT-LM
  dependency: the Kotlin classes then fail to resolve in the Java compile.
