import { projectSchema, proofsSchema } from "../schema";
import moonMail from "./moon-mail.json";
import cloudCustoms from "./cloud-customs.json";
import switchshift from "./switchshift.json";
import shadowPost from "./shadow-post.json";

// These documents are exported by Studio after visual authoring and recorded playtests.
export const studioGames = [
  { id: "b6e6db44-a9b2-4af7-821a-2333ec830005", export: moonMail },
  { id: "b6e6db44-a9b2-4af7-821a-2333ec830006", export: cloudCustoms },
  { id: "b6e6db44-a9b2-4af7-821a-2333ec830007", export: switchshift },
  { id: "b6e6db44-a9b2-4af7-821a-2333ec830008", export: shadowPost },
].map(({ id, export: draft }) => ({
  id, document: projectSchema.parse(draft.document), proofs: proofsSchema.parse(draft.proofs),
}));
