/**
 * @file Daml grammar for tree-sitter
 * @author Hanjun Kim <hallazzang@gmail.com>
 * @license MIT
 *
 * Daml is GHC Haskell with extra syntax, so this grammar extends tree-sitter-haskell.
 * Reference: Parser.y / Lexer.x in https://github.com/digital-asset/ghc (compiler/parser).
 */

/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

const haskell = require('tree-sitter-haskell/grammar')
const { sep1, semi, semi_opt, braces, layout, layout_sort_single } = require('tree-sitter-haskell/grammar/util.js')

// The first rule is the root, so rename Haskell's root rule to `daml`.
const { haskell: root, ...rules } = haskell.grammar.rules
const base = { grammar: { ...haskell.grammar, rules: { daml: root, ...rules } } }

/**
 * A `with` block: Daml opens a layout after `with`, and items may be separated by newlines, `;` or `,`.
 */
const with_layout = ($, rule) => seq(
  'with',
  // The layout is absent for an empty `with`, see `start_layout` in `src/scanner.c`.
  optional(seq(
    choice($._cmd_layout_start_with, alias($._cmd_layout_start_explicit, '{')),
    optional(seq(
      semi_opt($),
      sep1(choice(',', semi($)), rule),
      optional(choice(',', semi($))),
    )),
    $._layout_end,
  )),
)

/**
 * Record braces: Daml accepts `;` as well as `,` between items.
 */
const record_braces = ($, rule) => braces($, optional(seq(
  sep1(choice(',', ';'), rule),
  optional(choice(',', ';')),
)))

const parties = $ => seq(sep1(',', field('party', $._exp)), optional(','))

const where_layout = ($, rule) => optional(seq($._where, optional(layout($, rule))))

module.exports = grammar(base, {
  name: 'daml',

  // Must mirror the `Symbol` enum in `src/scanner.c`.
  externals: ($, original) => {
    const i = original.findIndex(r => r.name === '_cmd_layout_start_quote')
    return [...original.slice(0, i + 1), $._cmd_layout_start_with, ...original.slice(i + 1)]
  },

  rules: {
    // Daml swaps the colons: `:` is a type annotation and `::` is cons.
    _colon2: _ => ':',

    // ------------------------------------------------------------------------
    // records
    // ------------------------------------------------------------------------

    _with_fields: $ => with_layout($, field('field', $.field)),

    _record_fields: $ => choice(
      record_braces($, field('field', $.field)),
      $._with_fields,
    ),

    _exp_record: $ => prec('record', seq(
      field('expression', $.expression),
      choice(
        record_braces($, field('field', $.field_update)),
        with_layout($, field('field', $.field_update)),
      ),
    )),

    _pat_record: $ => prec('record', seq(
      field('constructor', $.pattern),
      choice(
        record_braces($, field('field', $.field_pattern)),
        with_layout($, field('field', $.field_pattern)),
      ),
    )),

    // ------------------------------------------------------------------------
    // declarations
    // ------------------------------------------------------------------------

    declaration: ($, original) => choice(
      original,
      $.template,
      $.interface,
      $.interface_instance,
      $.exception,
    ),

    // ------------------------------------------------------------------------
    // template
    // ------------------------------------------------------------------------

    template: $ => seq(
      'template',
      field('name', $._tyconid),
      field('fields', alias($._with_fields, $.fields)),
      where_layout($, field('declaration', $._template_decl)),
    ),

    _template_decl: $ => choice(
      $.ensure,
      $.signatory,
      $.observer,
      $.key,
      $.maintainer,
      $.choice,
      $.implements,
      $.interface_instance,
    ),

    ensure: $ => seq('ensure', field('expression', $._exp)),
    signatory: $ => seq('signatory', parties($)),
    observer: $ => seq('observer', parties($)),
    authority: $ => seq('authority', parties($)),
    maintainer: $ => seq('maintainer', parties($)),

    key: $ => seq(
      'key',
      field('expression', $.expression),
      $._colon2,
      field('type', $.type),
    ),

    // Daml opens a layout after `controller`.
    controller: $ => seq(
      'controller',
      layout_sort_single($, $._cmd_layout_start, parties($)),
    ),

    consuming: _ => choice('preconsuming', 'nonconsuming', 'postconsuming'),

    choice: $ => seq(
      optional(field('consuming', $.consuming)),
      'choice',
      field('name', $._tyconid),
      $._colon2,
      field('type', $.quantified_type),
      optional(field('fields', alias($._with_fields, $.fields))),
      choice(
        // Legacy: `[observer ps] controller ps` without `where`.
        seq(optional($.observer), $.controller),
        seq($._where, layout($, field('declaration', choice($.controller, $.observer, $.authority)))),
      ),
      field('body', alias($._exp_do, $.do)),
    ),

    // ------------------------------------------------------------------------
    // interface
    // ------------------------------------------------------------------------

    implements: $ => seq(
      'implements',
      field('interface', $._tyconids),
      optional(seq($._where, optional(field('declarations', $.instance_declarations)))),
    ),

    interface_instance: $ => seq(
      'interface',
      'instance',
      field('interface', $._tyconids),
      'for',
      field('template', $._tyconids),
      optional(seq($._where, optional(field('declarations', $.instance_declarations)))),
    ),

    requires: $ => seq('requires', sep1(',', field('interface', $._tyconids))),

    interface: $ => seq(
      'interface',
      field('name', $._tyconid),
      optional(field('requires', $.requires)),
      where_layout($, field('declaration', $._interface_decl)),
    ),

    _interface_decl: $ => choice(
      $.viewtype,
      $.choice,
      $.signature,
      $.interface_instance,
    ),

    viewtype: $ => seq('viewtype', field('type', $.type)),

    // ------------------------------------------------------------------------
    // exception
    // ------------------------------------------------------------------------

    exception: $ => seq(
      'exception',
      field('name', $._tyconid),
      optional(field('fields', alias($._with_fields, $.fields))),
      where_layout($, field('declaration', $.message)),
    ),

    message: $ => seq('message', field('expression', $._exp)),

    // ------------------------------------------------------------------------
    // try/catch
    // ------------------------------------------------------------------------

    _exp_try: $ => seq(
      'try',
      field('body', $._exp),
      'catch',
      field('alternatives', $.alternatives),
    ),

    // In a `do` block, `catch` may be on its own line, aligned with `try`.
    _stmt_try: $ => seq(
      'try',
      field('body', $._exp),
      semi($),
      'catch',
      field('alternatives', $.alternatives),
    ),

    expression: ($, original) => choice(original, alias($._exp_try, $.try)),

    statement: ($, original) => choice(original, alias($._stmt_try, $.try)),
  },
})
