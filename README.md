# tree-sitter-daml

[Daml](https://github.com/digital-asset/daml) grammar for [tree-sitter](https://tree-sitter.github.io/).

Daml is GHC Haskell plus contract syntax, so this grammar extends
[tree-sitter-haskell](https://github.com/tree-sitter/tree-sitter-haskell) and adds:

- `template`, `choice` (with `preconsuming`/`nonconsuming`/`postconsuming`), `controller`, `observer`,
  `signatory`, `authority`, `ensure`, `key`, `maintainer`
- `interface` (`requires`, `viewtype`, methods, choices), `interface instance ... for ...`, `implements`
- `exception` with `message`
- `try ... catch ...`
- `with` record syntax in data types, expressions and patterns
- Daml's swapped colons: `:` for type annotations and `::` for cons

The reference for the syntax is Daml's GHC fork:
[`compiler/parser/Parser.y` and `Lexer.x`](https://github.com/digital-asset/ghc/tree/da-master/compiler/parser).

## Development

```sh
npm install                # also builds the Node binding
npx tree-sitter generate
npx tree-sitter test       # corpus tests
npm test                   # Node binding
cargo test                 # Rust binding
```

Bindings are provided for Node, Rust and Python.

`src/scanner.c` is vendored from tree-sitter-haskell with Daml changes marked by `Daml:` comments.
The list of external symbols in `grammar.js` must stay in sync with the `Symbol` enum in the scanner.
