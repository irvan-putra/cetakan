// A fallback that invents a value: `state.value || 0`, `state.list || []`.
//
// The state object is the source of truth. When a property on it is missing, a literal on the
// right of `||` or `??` does not repair it: it substitutes a plausible value that the reader
// then takes as fact. That is the shape a `devicePixelRatio` fallback had in the repo this
// template was extracted from, and the sweep that removed it found the rest by hand. This rule
// finds them by machine.
//
// Narrow on purpose. It reports only when both halves match:
//   left  - a property read that starts at one of the roots named in the `roots` option;
//   right - a literal, an empty object, or an empty array.
// A guard whose right side is a computed value, another property, or a function call is left
// alone, and so is anything rooted anywhere else: `el[3] || []` where `el` is a label record
// means "this label has no alternates", which is a true statement about the data rather than a
// value invented for the reader. Those are named in the report, not silenced by widening this.
//
// `roots` is required rather than defaulted: a fallback rule that guesses which object is the
// state makes the mistake it reports. Point it at your own state object in eslint.config.js.
// cetakan reads `env` and nothing else, so that is what its config names.
//
// It ships as a warning, not an error. A project that clones this and points `roots` at its own
// state will find things on its first run, and an error on day one blocks every push before
// anyone has swept them. The condition for turning it into an error is: your own count
// (`npm run fallbacks`) is 0, and you want it to stay there.
/** @type {import("eslint").Rule.RuleModule} */
module.exports = {
  meta: {
    type: "problem",
    docs: {
      description:
        "report a literal fallback on a read of state, which invents a value",
    },
    schema: [
      {
        type: "object",
        properties: {
          roots: { type: "array", items: { type: "string" }, minItems: 1 },
        },
        required: ["roots"],
        additionalProperties: false,
      },
    ],
    messages: {
      inventing:
        "A literal fallback on a read of state invents a value: {{text}}. If the state can be missing, say so where it is read; if it cannot, drop the fallback.",
    },
  },
  create(context) {
    const roots = new Set(context.options[0].roots);

    // Walk down the member chain to the identifier it starts at, so `s.a.b` and `s.a?.b`
    // both count as a read of `s`.
    /** @param {any} node */
    const rootsAtState = (node) => {
      let n = node;
      while (n) {
        if (n.type === "ChainExpression") n = n.expression;
        else if (n.type === "MemberExpression") n = n.object;
        else break;
      }
      return !!n && n.type === "Identifier" && roots.has(n.name);
    };

    // The right side of a LogicalExpression is always a node, so there is no null case here.
    /** @param {any} node */
    const inventsAValue = (node) => {
      if (node.type === "Literal") return true;
      if (node.type === "TemplateLiteral" && node.expressions.length === 0)
        return true;
      if (node.type === "ObjectExpression") return node.properties.length === 0;
      if (node.type === "ArrayExpression") return node.elements.length === 0;
      return false;
    };

    return {
      /** @param {any} node */
      LogicalExpression(node) {
        if (node.operator !== "||" && node.operator !== "??") return;
        if (!rootsAtState(node.left) || !inventsAValue(node.right)) return;
        const text = context.sourceCode.getText(node);
        context.report({
          node,
          messageId: "inventing",
          data: { text: text.length > 70 ? text.slice(0, 70) + "..." : text },
        });
      },
    };
  },
};
