"""The identity guard's own tests: the rules it applies, and the push route that runs them.

The guard is cetakan's ci/pre-push-identity.sh and it is the only copy, so its tests are here beside
it. patuh no longer carries the file, and a test there would be a test of nothing.
"""

import os
import pathlib
import shutil
import subprocess
import tempfile
import unittest


class GuardScriptTests(unittest.TestCase):
    """The guard and the push route read the recorded lists and refuse what neither names.

    These run cetakan's real ci/pre-push-identity.sh and ci/push.sh in a throwaway repository,
    because the scripts are what an agent's clone obeys: a change to them that only the Python check
    noticed would still let a wrong identity through at the moment it is written. They live here
    because the guard lives here: patuh's copy is gone, and a test in patuh would be a test of a file
    that repository no longer has.
    """
    GUARD = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

    def setUp(self):
        self.dir = tempfile.mkdtemp()

    def repo(self, maintainers="M:\tIrvan Putra <irvan.putra@gmail.com>\n",
             contributors=None):
        d = os.path.join(self.dir, "r")
        os.makedirs(os.path.join(d, "ci"))
        for name in ("ci/push.sh",):
            shutil.copyfile(os.path.join(self.GUARD, name), os.path.join(d, name))
        if maintainers is not None:
            pathlib.Path(d, "MAINTAINERS").write_text(maintainers)
        if contributors is not None:
            pathlib.Path(d, "CONTRIBUTORS").write_text(contributors)
        subprocess.run(["git", "init", "-q", "-b", "main", d], check=True)
        # Installed the way a clone installs it: the guard sits in the hooks directory, and ci/push.sh
        # sources it from there rather than from a copy in the tree.
        hook = os.path.join(d, ".git", "hooks", "pre-push")
        os.makedirs(os.path.dirname(hook), exist_ok=True)
        shutil.copyfile(os.path.join(self.GUARD, "ci", "pre-push-identity.sh"), hook)
        os.chmod(hook, 0o755)
        return d

    def source(self, d):
        """Source the installed guard and print what it resolved to."""
        return subprocess.run(
            ["sh", "-c", 'GIT_IDENTITY_QUERY=1 . .git/hooks/pre-push && printf "%s\\n%s\\n%s\\n%s\\n" '
                         '"$GIT_IDENTITY_EMAIL" "$GIT_IDENTITY_ALSO" "$GIT_IDENTITY_PLATFORM_EMAIL" '
                         '"$GIT_IDENTITY_ALLOWED"'],
            cwd=d, capture_output=True, text=True)

    def test_the_identity_is_the_maintainer_address(self):
        out = self.source(self.repo())
        self.assertEqual(out.returncode, 0, out.stderr)
        lines = out.stdout.splitlines()
        self.assertEqual(lines[0], "irvan.putra@gmail.com")
        self.assertEqual(lines[1], "irvan-putra@users.noreply.github.com")
        self.assertEqual(lines[2], "noreply@github.com")

    def test_a_recorded_contributor_is_allowed(self):
        out = self.source(self.repo(contributors="N: Someone\nE: someone@example.org\n"))
        self.assertEqual(out.returncode, 0, out.stderr)
        self.assertIn("someone@example.org", out.stdout.splitlines()[3].split())

    def test_a_mistyped_maintainer_in_contributors_is_not_allowed(self):
        """The contributors bot records the authors a push carries, so a push
        that carries a mistyped maintainer address records that address
        (2026-12-25: irvan.puta@gmail.com, one letter short). The allowlist must
        not take it, or the guard accepts the very address it exists to refuse."""
        out = self.source(self.repo(
            contributors="N: irvan-putra\nE: irvan.puta@gmail.com\nD: a push\n"))
        self.assertEqual(out.returncode, 0, out.stderr)
        allowed = out.stdout.splitlines()[3].split()
        self.assertNotIn("irvan.puta@gmail.com", allowed)
        self.assertIn("irvan.putra@gmail.com", allowed)
        self.assertIn("irvan.puta@gmail.com", out.stderr)

    def test_a_maintainer_address_in_another_case_is_not_allowed(self):
        out = self.source(self.repo(
            contributors="N: Someone\nE: IRVAN.PUTA@GMAIL.COM\n"))
        self.assertEqual(out.returncode, 0, out.stderr)
        self.assertNotIn("irvan.puta@gmail.com", out.stdout.splitlines()[3].lower())

    def test_a_genuine_contributor_is_allowed_beside_a_refused_entry(self):
        """Refusing the maintainer's own entry must not cost a real person: the
        list still carries everyone else it recorded."""
        out = self.source(self.repo(
            contributors="N: irvan-putra\nE: irvan.puta@gmail.com\n"
                         "\nN: Someone\nE: someone@example.org\n"))
        self.assertEqual(out.returncode, 0, out.stderr)
        allowed = out.stdout.splitlines()[3].split()
        self.assertIn("someone@example.org", allowed)
        self.assertNotIn("irvan.puta@gmail.com", allowed)

    def test_without_a_maintainer_it_refuses(self):
        out = self.source(self.repo(maintainers=None))
        self.assertNotEqual(out.returncode, 0)
        self.assertIn("MAINTAINERS", out.stderr)

    def test_a_maintainers_file_naming_nobody_refuses(self):
        out = self.source(self.repo(maintainers="# nobody here\n"))
        self.assertNotEqual(out.returncode, 0)
        self.assertIn("names no maintainer address", out.stderr)

    def commit(self, d, who, email):
        # The committer as well as the author: this environment exports a
        # committer identity of its own, which is exactly what the guard is for.
        env = dict(os.environ, GIT_COMMITTER_NAME=who, GIT_COMMITTER_EMAIL=email)
        return subprocess.run(["git", "-C", d, "commit", "-q", "--allow-empty", "-m", "x",
                               "--author", "%s <%s>" % (who, email)],
                              capture_output=True, text=True, env=env)

    def push(self, d):
        return subprocess.run(["sh", "ci/push.sh", "origin", "main"], cwd=d,
                              capture_output=True, text=True)

    def test_a_push_refuses_an_address_nobody_records(self):
        d = self.repo()
        remote = os.path.join(self.dir, "remote.git")
        subprocess.run(["git", "init", "-q", "--bare", remote], check=True)
        subprocess.run(["git", "-C", d, "remote", "add", "origin", remote], check=True)
        self.assertEqual(self.commit(d, "Nobody", "nobody@example.invalid").returncode, 0)
        out = self.push(d)
        self.assertNotEqual(out.returncode, 0)
        self.assertIn("nobody@example.invalid", out.stderr)

    def test_a_push_carries_the_owner_and_a_recorded_contributor(self):
        d = self.repo(contributors="N: Someone\nE: someone@example.org\nD: a pull request\n")
        remote = os.path.join(self.dir, "remote.git")
        subprocess.run(["git", "init", "-q", "--bare", remote], check=True)
        subprocess.run(["git", "-C", d, "remote", "add", "origin", remote], check=True)
        self.assertEqual(self.commit(d, "Someone", "someone@example.org").returncode, 0)
        out = self.push(d)
        self.assertEqual(out.returncode, 0, out.stderr)
        self.assertIn("pushed main", out.stdout)

    def test_a_platform_sender_still_passes(self):
        """GitHub's own senders are the platform's, not a person's: the web UI and
        merge buttons write noreply@github.com, and a workflow's own API commit is
        "GitHub Actions Bot". Both checks must allow them, or the gate fails on a
        commit nobody wrote and everyone learns to ignore it (kembang,
        ai-response/issue-7, 2026-12-22)."""
        d = self.repo()
        remote = os.path.join(self.dir, "remote.git")
        subprocess.run(["git", "init", "-q", "--bare", remote], check=True)
        subprocess.run(["git", "-C", d, "remote", "add", "origin", remote], check=True)
        self.assertEqual(self.commit(d, "GitHub Actions Bot",
                                     "actions" + "@" + "github.com").returncode, 0)
        out = self.push(d)
        self.assertEqual(out.returncode, 0, out.stderr)
        self.assertIn("pushed main", out.stdout)

    def test_a_push_of_the_maintainers_own_commit_still_passes(self):
        """The rule refuses the maintainer as a contributor, never the maintainer
        as the author of his own commits: every push here carries his address."""
        d = self.repo()
        remote = os.path.join(self.dir, "remote.git")
        subprocess.run(["git", "init", "-q", "--bare", remote], check=True)
        subprocess.run(["git", "-C", d, "remote", "add", "origin", remote], check=True)
        self.assertEqual(self.commit(d, "irvan-putra", "irvan.putra@gmail.com").returncode, 0)
        out = self.push(d)
        self.assertEqual(out.returncode, 0, out.stderr)
        self.assertIn("pushed main", out.stdout)

    def test_a_push_refuses_a_mistyped_maintainer_address(self):
        """The 2026-12-25 shape: the address is recorded in CONTRIBUTORS by the
        contributors bot, and the push carries it. It is still refused, and the
        message says why rather than only that nobody records it."""
        d = self.repo(contributors="N: irvan-putra\nE: irvan.puta@gmail.com\nD: a push\n")
        remote = os.path.join(self.dir, "remote.git")
        subprocess.run(["git", "init", "-q", "--bare", remote], check=True)
        subprocess.run(["git", "-C", d, "remote", "add", "origin", remote], check=True)
        self.assertEqual(self.commit(d, "irvan-putra", "irvan.puta@gmail.com").returncode, 0)
        out = self.push(d)
        self.assertNotEqual(out.returncode, 0)
        self.assertIn("irvan.puta@gmail.com", out.stderr)
        self.assertIn("one or two edits", out.stderr)

    def test_a_push_refuses_the_maintainers_name_with_another_address(self):
        """A contributor is never the maintainer under another spelling: the
        name is refused even when the address is a recorded person's."""
        d = self.repo(contributors="N: Someone\nE: someone@example.org\n")
        remote = os.path.join(self.dir, "remote.git")
        subprocess.run(["git", "init", "-q", "--bare", remote], check=True)
        subprocess.run(["git", "-C", d, "remote", "add", "origin", remote], check=True)
        self.assertEqual(self.commit(d, "Irvan Putra", "someone@example.org").returncode, 0)
        out = self.push(d)
        self.assertNotEqual(out.returncode, 0)
        self.assertIn("the maintainer's own name", out.stderr)

    def test_an_allowed_address_does_not_override_the_maintainer_rule(self):
        """PUSH_IDENTITY_ALLOW is for a person you checked. It cannot re-admit
        the maintainer's own address or one a letter away from it."""
        d = self.repo()
        remote = os.path.join(self.dir, "remote.git")
        subprocess.run(["git", "init", "-q", "--bare", remote], check=True)
        subprocess.run(["git", "-C", d, "remote", "add", "origin", remote], check=True)
        # The name is somebody else's on purpose: this test is about the address, and a commit
        # carrying the maintainer's name is refused by the name rule before the address is read.
        self.assertEqual(self.commit(d, "Someone Else", "irvan.puta@gmail.com").returncode, 0)
        env = dict(os.environ, PUSH_IDENTITY_ALLOW="irvan.puta@gmail.com")
        out = subprocess.run(["sh", "ci/push.sh", "origin", "main"], cwd=d,
                             capture_output=True, text=True, env=env)
        self.assertNotEqual(out.returncode, 0)
        self.assertIn("one or two edits", out.stderr)



class PrePushGuardTests(unittest.TestCase):
    """The identity guard patuh ships refuses a commit carrying an address no repository records.

    It runs as a real pre-push hook here, because the hook is what a plain `git push` obeys: a
    rule only ci/push.sh applies is a rule an agent can walk around by not using ci/push.sh.
    """

    ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    ZERO = "0" * 40

    def setUp(self):
        self.dir = tempfile.mkdtemp()
        repo = os.path.join(self.dir, "r")
        os.makedirs(os.path.join(repo, "ci"))
        for name in ("ci/pre-push-identity.sh",):
            shutil.copyfile(os.path.join(self.ROOT, name), os.path.join(repo, name))
        pathlib.Path(repo, "MAINTAINERS").write_text(
            "M:\tIrvan Putra <irvan.putra@gmail.com>\n")
        pathlib.Path(repo, "CONTRIBUTORS").write_text("")
        pathlib.Path(repo, "a.txt").write_text("one\n")
        subprocess.run(["git", "init", "-q", "-b", "main", repo], check=True)
        self.repo = repo

    def commit(self, name, email):
        subprocess.run(["git", "add", "a.txt"], cwd=self.repo, check=True)
        subprocess.run(
            ["git", "-c", "user.name=" + name, "-c", "user.email=" + email,
             "commit", "-q", "-m", "a change"],
            cwd=self.repo, check=True)
        return subprocess.run(["git", "rev-parse", "HEAD"], cwd=self.repo,
                              capture_output=True, text=True, check=True).stdout.strip()

    def hook(self, sha):
        lines = "refs/heads/main %s refs/heads/main %s\n" % (sha, self.ZERO)
        return subprocess.run(["sh", "ci/pre-push-identity.sh"], cwd=self.repo,
                              input=lines, capture_output=True, text=True)

    def test_it_refuses_a_commit_carrying_an_address_no_repository_records(self):
        result = self.hook(self.commit("Instinct Agent", "agent@instinct.test"))
        self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
        self.assertIn("refusing the push", result.stderr)

    def test_it_passes_the_maintainers_own_commit(self):
        result = self.hook(self.commit("irvan-putra", "irvan.putra@gmail.com"))
        self.assertEqual(result.returncode, 0, result.stderr)



if __name__ == "__main__":
    unittest.main()
