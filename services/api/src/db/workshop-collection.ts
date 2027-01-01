import { randomUUID } from "node:crypto";
import { todayDropDate, type PrismaClient } from "@oddly/shared";
import {
  ENGINE_VERSION, validateProject, workshopCollection, workshopProofs,
} from "@oddly/shared/engine";

export async function publishWorkshopCollection(db: PrismaClient, day = todayDropDate()) {
  const entries = workshopCollection.map((game, index) => {
    const document = game.create();
    const proofs = workshopProofs(document, index);
    const checked = validateProject(document, proofs);
    if (checked.errors.length) throw Error(checked.errors.join(" "));
    return { id: game.id, document: JSON.stringify(document), proofs: JSON.stringify(proofs) };
  });
  return db.$transaction(async (tx) => {
    let installed = 0;
    for (const entry of entries) {
      // Stable project IDs make this release idempotent and preserve later Studio edits.
      const inserted = await tx.$executeRaw`
        INSERT INTO engine_projects(id) VALUES(${entry.id}) ON CONFLICT DO NOTHING
      `;
      if (!inserted) continue;
      let parent: string | null = null;
      for (const action of ["draft", "approve", "publish"] as const) {
        const revision = randomUUID();
        await tx.$executeRaw`
          INSERT INTO engine_revisions(id,project_id,parent_id,action,document,proofs,engine_version,actor,note)
          VALUES(${revision},${entry.id},${parent},${action},${entry.document}::jsonb,${entry.proofs}::jsonb,
            ${ENGINE_VERSION},'workshop-collection','OmeTwin original collection')
        `;
        parent = revision;
      }
      await tx.$executeRaw`UPDATE engine_projects SET head=${parent} WHERE id=${entry.id}`;
      await tx.$executeRaw`
        INSERT INTO engine_publications(project_id,day,revision_id,active)
        VALUES(${entry.id},${day}::date,${parent},true)
      `;
      installed++;
    }
    return installed;
  });
}
