#!/usr/bin/env node
// Tests for tools/eslint_rules/no-inventing-fallback.js. Run: npm run unit, or on its own
// with node --test tools/eslint_rules/no_inventing_fallback.test.js
//
// The rule is code that decides what the rest of the repo is allowed to do, so it gets the same
// treatment as the site: the cases it must flag, the cases it must not flag, the schema option,
// and an honest list of what it does not see at all. RuleTester's describe and it are replaced
// with plain functions so this runs under node:test with no framework of its own.
const { test } = require("node:test"),
  { RuleTester } = require("eslint"),
  rule = require("./no-inventing-fallback.js");

RuleTester.describe = (name, fn) => fn();
RuleTester.it = (name, fn) => fn();
RuleTester.itOnly = (name, fn) => fn();

const tester = new RuleTester({
  languageOptions: { ecmaVersion: 2022, sourceType: "script" },
});

/** @type {[{ roots: string[] }]} the option every case passes, since roots is required */
const atState = [{ roots: ["state"] }];
const invents = [{ messageId: "inventing" }];

test("flags a state read with a literal on the right", () => {
  tester.run("no-inventing-fallback", rule, {
    valid: [],
    invalid: [
      {
        code: "const u = state.units || [];",
        options: atState,
        errors: invents,
      },
      { code: "const f = state.war || {};", options: atState, errors: invents },
      { code: "const n = state.turn || 0;", options: atState, errors: invents },
      {
        code: "const b = state.seen ?? false;",
        options: atState,
        errors: invents,
      },
      {
        code: 'const s = state.label ?? "";',
        options: atState,
        errors: invents,
      },
    ],
  });
});

test("flags a nested read, and a read behind optional chaining", () => {
  tester.run("no-inventing-fallback", rule, {
    valid: [],
    invalid: [
      {
        code: "const v = state.a.b.c || 0;",
        options: atState,
        errors: invents,
      },
      { code: "const v = state.a?.b || 0;", options: atState, errors: invents },
      { code: "const v = state?.a ?? 1;", options: atState, errors: invents },
      { code: "const v = state.a[0] || 0;", options: atState, errors: invents },
    ],
  });
});

test("flags a fallback inside a template literal, a default or an object", () => {
  tester.run("no-inventing-fallback", rule, {
    valid: [],
    invalid: [
      {
        code: "const s = `${state.turn || 0}`;",
        options: atState,
        errors: invents,
      },
      {
        code: "function f(x = state.turn || 0) { return x; }",
        options: atState,
        errors: invents,
      },
      {
        code: "const o = { n: state.turn || 0 };",
        options: atState,
        errors: invents,
      },
    ],
  });
});

test("flags an empty template, and shortens a long expression in the message", () => {
  tester.run("no-inventing-fallback", rule, {
    valid: [],
    invalid: [
      { code: "const v = state.a || ``;", options: atState, errors: invents },
      {
        code: "const v = state.aVeryLongPropertyNameOnTheState.andAnotherPart.ofIt.andOneMore || 0;",
        options: atState,
        errors: invents,
      },
    ],
  });
});

test("honours the roots option", () => {
  tester.run("no-inventing-fallback", rule, {
    valid: [
      { code: "const v = state.turn || 0;", options: [{ roots: ["LP"] }] },
    ],
    invalid: [
      {
        code: "const v = LP.z || 0;",
        options: [{ roots: ["LP"] }],
        errors: invents,
      },
      {
        code: "const v = LP.z || 0;",
        options: [{ roots: ["state", "LP"] }],
        errors: invents,
      },
    ],
  });
});

test("leaves a guard, a real value and another object alone", () => {
  tester.run("no-inventing-fallback", rule, {
    valid: [
      {
        code: "function f() { if (state.a === null) return; }",
        options: atState,
      },
      {
        code: "function f() { if (state.a != null && state.a.b) return; }",
        options: atState,
      },
      { code: "const v = state.a || state.b;", options: atState },
      { code: "const v = state.a || other;", options: atState },
      { code: "const v = state.a || compute();", options: atState },
      { code: "const v = state.a || (state.b ? 1 : 2);", options: atState },
      { code: "const v = x || 0;", options: atState },
      { code: "const v = el[3] || [];", options: atState },
      { code: "const v = state.a ? 1 : 0;", options: atState },
      { code: "const v = state.a || { b: 1 };", options: atState },
      { code: "const v = state.a || [1];", options: atState },
      { code: "const v = state.a || `x${b}`;", options: atState },
    ],
    // one case that does trip it, so this block tests both halves
    invalid: [
      { code: "const v = state.a || 0;", options: atState, errors: invents },
    ],
  });
});

// What the rule does not see. Each of these invents a value and passes, and they are written
// here as passing cases so the gap is recorded rather than assumed away. A person still has to
// look for these; the rule is not a proof.
test("does not see a destructure with a default", () => {
  tester.run("no-inventing-fallback", rule, {
    valid: [{ code: "const { turn = 0 } = state;", options: atState }],
    invalid: [],
  });
});

test("does not see a fallback on a call result", () => {
  tester.run("no-inventing-fallback", rule, {
    valid: [
      { code: "const v = state.get() || 0;", options: atState },
      { code: "const v = state.get() ?? [];", options: atState },
      { code: "const v = state.list.at(0) || 0;", options: atState },
    ],
    invalid: [],
  });
});

test("does not see a fallback on an object that is not named in roots", () => {
  tester.run("no-inventing-fallback", rule, {
    valid: [
      { code: "const v = window.VEH_P[k] || {};", options: atState },
      { code: "const v = KINGDOMS[0].cities || [];", options: atState },
    ],
    invalid: [],
  });
});
