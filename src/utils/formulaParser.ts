// Offline recursive-descent math expression evaluator for Custom Distances & Theorems.
// Zero eval() or Function() usage: safe and deterministic.

type Token =
  | { type: 'num'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: string }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'comma' };

const REDUCTION_FUNCS = new Set(['sum', 'mean', 'max', 'min']);
const SCALAR_FUNCS = new Set(['abs', 'sqrt', 'exp', 'ln', 'log', 'sin', 'cos', 'pow', 'max', 'min']);

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < expr.length && /[0-9.eE]/.test(expr[i])) {
        numStr += expr[i];
        i++;
      }
      const val = Number(numStr);
      if (Number.isNaN(val)) throw new Error(`Invalid number "${numStr}"`);
      tokens.push({ type: 'num', value: val });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let ident = '';
      while (i < expr.length && /[a-zA-Z0-9_]/.test(expr[i])) {
        ident += expr[i];
        i++;
      }
      tokens.push({ type: 'ident', value: ident.toLowerCase() });
      continue;
    }
    if ('+-*/^'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma' });
      i++;
      continue;
    }
    throw new Error(`Unsupported character "${ch}" in formula`);
  }
  return tokens;
}

interface EvalContext {
  a: number[];
  b: number[];
  coordIdx: number | null;
}

class FormulaParser {
  private pos = 0;
  constructor(private tokens: Token[]) {}

  parseExpression(ctx: EvalContext): number {
    let left = this.parseTerm(ctx);
    while (this.peekOp('+') || this.peekOp('-')) {
      const op = (this.consume() as { type: 'op'; value: string }).value;
      const right = this.parseTerm(ctx);
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  private parseTerm(ctx: EvalContext): number {
    let left = this.parsePower(ctx);
    while (this.peekOp('*') || this.peekOp('/')) {
      const op = (this.consume() as { type: 'op'; value: string }).value;
      const right = this.parsePower(ctx);
      if (op === '/') {
        left = Math.abs(right) < 1e-12 ? 0 : left / right;
      } else {
        left *= right;
      }
    }
    return left;
  }

  private parsePower(ctx: EvalContext): number {
    const base = this.parseUnary(ctx);
    if (this.peekOp('^')) {
      this.consume();
      const exp = this.parsePower(ctx);
      return Math.pow(base, exp);
    }
    return base;
  }

  private parseUnary(ctx: EvalContext): number {
    if (this.peekOp('-')) {
      this.consume();
      return -this.parseUnary(ctx);
    }
    if (this.peekOp('+')) {
      this.consume();
      return this.parseUnary(ctx);
    }
    return this.parsePrimary(ctx);
  }

  private parsePrimary(ctx: EvalContext): number {
    const tok = this.tokens[this.pos];
    if (!tok) throw new Error('Unexpected end of formula');

    if (tok.type === 'num') {
      this.pos++;
      return tok.value;
    }

    if (tok.type === 'lparen') {
      this.pos++;
      const val = this.parseExpression(ctx);
      if (this.tokens[this.pos]?.type !== 'rparen') {
        throw new Error('Missing closing parenthesis ")"');
      }
      this.pos++;
      return val;
    }

    if (tok.type === 'ident') {
      const name = tok.value;
      this.pos++;

      // Function call
      if (this.tokens[this.pos]?.type === 'lparen') {
        this.pos++; // skip '('

        // Vector reduction functions: sum(...), mean(...), max(...), min(...) when 1 arg
        if (REDUCTION_FUNCS.has(name) && ctx.coordIdx === null) {
          const argStart = this.pos;
          // Check if it has a comma (e.g., max(a, b) with 2 scalar args)
          let depth = 0;
          let hasComma = false;
          for (let k = argStart; k < this.tokens.length; k++) {
            const t = this.tokens[k];
            if (t.type === 'lparen') depth++;
            else if (t.type === 'rparen') {
              if (depth === 0) break;
              depth--;
            } else if (t.type === 'comma' && depth === 0) {
              hasComma = true;
              break;
            }
          }

          if (!hasComma) {
            const dims = ctx.a.length;
            const values: number[] = [];
            let endPos = argStart;
            for (let i = 0; i < dims; i++) {
              this.pos = argStart;
              const val = this.parseExpression({ ...ctx, coordIdx: i });
              endPos = this.pos;
              values.push(val);
            }
            this.pos = endPos;
            if (this.tokens[this.pos]?.type !== 'rparen') {
              throw new Error(`Missing closing ")" after ${name}(...)`);
            }
            this.pos++;

            if (name === 'sum') return values.reduce((acc, v) => acc + v, 0);
            if (name === 'mean') return values.reduce((acc, v) => acc + v, 0) / Math.max(1, dims);
            if (name === 'max') return Math.max(...values);
            if (name === 'min') return Math.min(...values);
          }
        }

        // Standard scalar functions
        const args: number[] = [];
        if (this.tokens[this.pos]?.type !== 'rparen') {
          args.push(this.parseExpression(ctx));
          while (this.tokens[this.pos]?.type === 'comma') {
            this.pos++;
            args.push(this.parseExpression(ctx));
          }
        }
        if (this.tokens[this.pos]?.type !== 'rparen') {
          throw new Error(`Missing closing ")" in ${name}(...)`);
        }
        this.pos++;

        if (!SCALAR_FUNCS.has(name)) {
          throw new Error(`Unknown function "${name}"`);
        }
        const a0 = args[0] ?? 0;
        switch (name) {
          case 'abs':
            return Math.abs(a0);
          case 'sqrt':
            return Math.sqrt(Math.max(0, a0));
          case 'exp':
            return Math.exp(Math.min(50, a0));
          case 'ln':
          case 'log':
            return Math.log(Math.max(1e-12, Math.abs(a0)));
          case 'sin':
            return Math.sin(a0);
          case 'cos':
            return Math.cos(a0);
          case 'pow':
            return Math.pow(a0, args[1] ?? 1);
          case 'max':
            return Math.max(...args);
          case 'min':
            return Math.min(...args);
        }
      }

      // Variable lookup
      if (name === 'pi') return Math.PI;
      if (name === 'e') return Math.E;
      if (name === 'd') return ctx.a.length;
      if (name === 'dot') {
        let dot = 0;
        for (let i = 0; i < ctx.a.length; i++) dot += ctx.a[i] * ctx.b[i];
        return dot;
      }
      if (name === 'norm_x') {
        return Math.sqrt(ctx.a.reduce((s, v) => s + v * v, 0));
      }
      if (name === 'norm_y') {
        return Math.sqrt(ctx.b.reduce((s, v) => s + v * v, 0));
      }

      if (ctx.coordIdx !== null) {
        const xi = ctx.a[ctx.coordIdx] ?? 0;
        const yi = ctx.b[ctx.coordIdx] ?? 0;
        if (name === 'xi' || name === 'x') return xi;
        if (name === 'yi' || name === 'y') return yi;
        if (name === 'dx') return xi - yi;
        if (name === 'adx') return Math.abs(xi - yi);
        if (name === 'i') return ctx.coordIdx + 1;
      }

      throw new Error(
        ctx.coordIdx === null
          ? `Variable "${name}" must be used inside sum(...), mean(...), max(...), or min(...)`
          : `Unknown variable "${name}"`
      );
    }

    throw new Error('Invalid syntax in formula');
  }

  private peekOp(op: string): boolean {
    const t = this.tokens[this.pos];
    return t?.type === 'op' && t.value === op;
  }

  private consume(): Token {
    return this.tokens[this.pos++];
  }

  ensureEnd() {
    if (this.pos < this.tokens.length) {
      throw new Error('Unexpected trailing symbols in formula');
    }
  }
}

export function evaluateCustomFormula(formula: string, a: number[], b: number[]): number {
  const tokens = tokenize(formula);
  if (tokens.length === 0) throw new Error('Formula cannot be empty');
  const parser = new FormulaParser(tokens);
  const result = parser.parseExpression({ a, b, coordIdx: null });
  parser.ensureEnd();
  if (!Number.isFinite(result) || Number.isNaN(result)) {
    return 1e6;
  }
  return Math.abs(result);
}

export function validateCustomFormula(
  formula: string
): { valid: true; sampleOutput: number } | { valid: false; error: string } {
  try {
    const res = evaluateCustomFormula(formula, [1, 2, 3], [4, 6, 3]);
    return { valid: true, sampleOutput: Number(res.toFixed(4)) };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Invalid formula syntax',
    };
  }
}
