import type { CommandDefinition } from "../types.js";
import { scanCommand } from "./scan.js";
import { auditCommand } from "./audit.js";
import { fixCommand } from "./fix.js";
import { schemaCommand } from "./schema.js";
import { metaCommand } from "./meta.js";
import { newBlogCommand } from "./new-blog.js";
import { localizeCommand } from "./localize.js";
import { competitorCommand } from "./competitor.js";
import { getKeywordCommands } from "./keywords.js";
import { aeoCommand } from "./aeo.js";

export function getBuiltInCommands(): CommandDefinition[] {
  return [
    scanCommand,
    auditCommand,
    aeoCommand,
    fixCommand,
    schemaCommand,
    metaCommand,
    newBlogCommand,
    localizeCommand,
    competitorCommand,
    ...getKeywordCommands(),
  ];
}
