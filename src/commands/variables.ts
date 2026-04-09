export interface SubstitutionContext {
  prev: string | undefined;
  input: Record<string, string>;
  project: Record<string, string>;
}

export function substituteVariables(
  args: Record<string, string> | undefined,
  ctx: SubstitutionContext,
): Record<string, unknown> {
  if (!args) return {};

  const result: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(args)) {
    result[key] = substituteValue(value, ctx);
  }

  return result;
}

function substituteValue(value: string, ctx: SubstitutionContext): string {
  let result = value;

  // Replace $prev
  result = result.replace(/\$prev/g, ctx.prev ?? "");

  // Replace $input.fieldName
  result = result.replace(/\$input\.(\w+)/g, (_match, field: string) => {
    return ctx.input[field] ?? "";
  });

  // Replace $project.fieldName
  result = result.replace(/\$project\.(\w+)/g, (_match, field: string) => {
    return ctx.project[field] ?? "";
  });

  return result;
}
