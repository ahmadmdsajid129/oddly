import { randomUUID } from "node:crypto";
import { todayDropDate, type PrismaClient } from "@oddly/shared";
import {
  ENGINE_VERSION, validateProject, workshopCollection, workshopProofs,
} from "@oddly/shared/engine";
import { studioGames } from "@oddly/shared/studio-games";

export async function publishWorkshopCollection(db: PrismaClient, day = todayDropDate()) {
  const courses = workshopCollection.map((game, index) => {
    const document = game.create();
    const proofs = workshopProofs(document, index);
    const note = index === 2 ? "OmeTwin illustrated house edition" : "OmeTwin illustrated Workshop edition";
    return { id: game.id, note, document, proofs };
  });
  const entries = [...courses, ...studioGames.map((game) => ({ ...game, note: "OmeTwin 3D Studio release" }))]
    .map(({ id, note, document, proofs }) => {
      const checked = validateProject(document, proofs);
      if (checked.errors.length) throw Error(checked.errors.join(" "));
      return { id, note, document: JSON.stringify(document), proofs: JSON.stringify(proofs) };
    });
  return db.$transaction(async (tx) => {
    let installed = 0;
    for (const entry of entries) {
      // Upgrade only the untouched launch edition. Existing rooms retain their revision IDs.
      const inserted = await tx.$executeRaw`
        INSERT INTO engine_projects(id) VALUES(${entry.id}) ON CONFLICT DO NOTHING
      `;
      let parent: string | null = null;
      if (!inserted) {
        const [project] = await tx.$queryRaw<{ head: string | null }[]>`
          SELECT head FROM engine_projects WHERE id=${entry.id} FOR UPDATE
        `;
        if (!project?.head) continue;
        const [launch] = await tx.$queryRaw<{ id: string }[]>`
          SELECT r.id FROM engine_revisions r
          JOIN engine_publications p ON p.revision_id=r.id AND p.project_id=r.project_id
          WHERE r.id=${project.head} AND r.actor='workshop-collection' AND r.action='publish'
            AND ((r.note='OmeTwin original collection' AND jsonb_array_length(r.document->'scenes')=3)
              OR r.note='OmeTwin Workshop five-level edition')
            AND p.active AND p.day<=${day}::date
        `;
        if (!launch) continue;
        parent = launch.id;
      }
      for (const action of ["draft", "approve", "publish"] as const) {
        const revision = randomUUID();
        await tx.$executeRaw`
          INSERT INTO engine_revisions(id,project_id,parent_id,action,document,proofs,engine_version,actor,note)
          VALUES(${revision},${entry.id},${parent},${action},${entry.document}::jsonb,${entry.proofs}::jsonb,
            ${ENGINE_VERSION},'workshop-collection',${entry.note})
        `;
        parent = revision;
      }
      await tx.$executeRaw`UPDATE engine_projects SET head=${parent} WHERE id=${entry.id}`;
      await tx.$executeRaw`
        INSERT INTO engine_publications(project_id,day,revision_id,active)
        VALUES(${entry.id},${day}::date,${parent},true)
        ON CONFLICT (project_id,day) DO UPDATE SET revision_id=excluded.revision_id,active=true
      `;
      installed++;
    }
    return installed;
  });
}
