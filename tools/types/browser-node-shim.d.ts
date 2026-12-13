// The site scripts are browser scripts that also run under node: tools/unit_tests.js requires
// site/app.js and reads module.exports. A page program has the DOM library and no node types, so
// this declares the two node names those files use, instead of pulling all of @types/node into a
// program that is meant to model a browser.
declare var module: { exports: unknown };
declare function require(id: string): unknown;
