import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { prisma } from "./db/client.js";
import { migratePairing } from "./db/pairing-migration.js";
import { assignCoincidence } from "./db/coincidence-library.js";
import { accountRestriction, restrictAccount } from "./db/chat-safety.js";
import { buildServer } from "./server.js";
import { signAccessToken } from "./auth/tokens.js";

it.skipIf(!process.env.DATABASE_URL?.includes("oddly_pairing_qa"))(
  "bulk content, concurrent unique reservations and account sanction ladder",
  async () => {
    const database = new URL(process.env.DATABASE_URL!).pathname.slice(1);
    if (!/^oddly_pairing_qa(?:_\d+)?$/.test(database)) throw Error("Isolated QA required");
    await migratePairing(prisma, database);
    const app = await buildServer({ logger: false, underPressure: false });
    const tag = randomUUID().slice(0, 8).replace(/\d/g, "a");
    const ids = [randomUUID(), randomUUID(), randomUUID()];
    const players = [randomUUID(), randomUUID(), randomUUID()];
    const orbits = [randomUUID(), randomUUID()];
    const oldSecret = process.env.ADMIN_OPS_SECRET;
    process.env.ADMIN_OPS_SECRET = randomUUID();
    const headers = {
      "x-admin-secret": process.env.ADMIN_OPS_SECRET,
      "x-admin-role": "owner",
      "x-admin-id": "qa",
    };
    const prefix = `QA ${tag} puzzle `;
    try {
      const batch = Array.from({ length: 1000 }, (_, i) => ({
        prompt: prefix + i + "?",
        a: "Moon",
        b: "Sun",
      }));
      const importBatch = (payload: unknown) =>
        app.inject({
          method: "POST",
          url: "/v1/admin/coincidence/import",
          headers,
          payload: payload as object,
        });
      expect((await app.inject({ url: "/v1/admin/coincidence" })).statusCode).toBe(403);
      expect((await importBatch(batch)).json()).toEqual({ added: 1000, duplicates: 0 });
      expect((await importBatch([{ ...batch[0], a: "Sun", b: "Moon" }])).json()).toEqual({
        added: 0,
        duplicates: 1,
      });
      const rows = await prisma.$queryRaw<
        { id: string }[]
      >`SELECT id FROM coincidence_questions WHERE prompt LIKE ${prefix + "%"}`;
      expect(rows).toHaveLength(1000);
      const library=await app.inject({url:"/v1/admin/coincidence?page=0",headers});
      expect(library.statusCode).toBe(200);
      expect(library.json().questions).toHaveLength(1000);
      expect(library.json().hasMore).toBe(true);
      const [starter]=await prisma.$queryRaw<{count:number;reserve:number}[]>`SELECT count(*)::int AS count,count(*) FILTER(WHERE reserve)::int AS reserve FROM coincidence_questions WHERE id LIKE 'starter-%' AND status='approved'`;
      expect(starter).toMatchObject({count:500,reserve:50});
      const similar=await app.inject({url:`/v1/admin/coincidence/similar/${rows[0]!.id}`,headers});
      expect(similar.statusCode).toBe(200);
      expect(similar.json().similar.length).toBeGreaterThan(0);
      expect(
        (
          await app.inject({
            method: "POST",
            url: "/v1/admin/coincidence/status",
            headers,
            payload: { ids: rows.map((r) => r.id), status: "approved" },
          })
        ).json().changed
      ).toBe(1000);
      await prisma.account.createMany({
        data: ids.map((id) => ({ id, google_sub: id, email_hash: id, display_name: "Test" })),
      });
      await prisma.$executeRaw`INSERT INTO coincidence_exposures(account_id,question_id) SELECT p.id,q.id FROM accounts p CROSS JOIN coincidence_questions q WHERE p.id=ANY(${ids}::text[]) AND q.id LIKE 'starter-%' ON CONFLICT DO NOTHING`;
      await prisma.player.createMany({
        data: players.map((id, i) => ({
          id,
          did: id,
          account_id: ids[i],
          region: "IN",
          age_band: "18-24",
          age_confirmed_at: new Date(),
        })),
      });
      await prisma.orbit.createMany({
        data: orbits.map((id, i) => {
          const pair = [players[0]!, players[i + 1]!].sort();
          return {
            id,
            player_a_id: pair[0]!,
            player_b_id: pair[1]!,
            started_on: new Date(),
            status: "active",
          };
        }),
      });
      const picks = await Promise.all(
        orbits.map((orbit, i) =>
          prisma.$transaction((db) => assignCoincidence(db, orbit, ids[0]!, ids[i + 1]!))
        )
      );
      expect(picks[0]).not.toBeNull();
      expect(picks[1]).not.toBeNull();
      expect(picks[0]?.id).not.toBe(picks[1]?.id);
      expect(
        await prisma.$transaction((db) => assignCoincidence(db, orbits[0]!, ids[1]!, ids[0]!))
      ).toEqual(picks[0]);
      const signed=await Promise.all(ids.map(async accountId=>({authorization:"Bearer "+await signAccessToken({accountId,emailHash:accountId,displayName:"QA"})})));
      expect((await app.inject({url:"/v1/me/coincidence-language",headers:signed[1]})).json().language).toBe("en");
      for(const index of [1,2])expect((await app.inject({url:"/v1/me/coincidence-language",method:"POST",headers:signed[index],payload:{language:"hi"}})).json().language).toBe("hi");
      expect((await app.inject({url:"/v1/me/coincidence-language",method:"POST",headers:signed[1],payload:{language:"unknown"}})).statusCode).toBe(400);
      const hindiPrompt=prefix+"आज का खेल कैसा लगा?";
      expect((await importBatch([{prompt:hindiPrompt,a:"बहुत अच्छा",b:"थोड़ा कठिन",language:"hi",topic:"games"}])).json().added).toBe(1);
      const [hindi]=await prisma.$queryRaw<{id:string;language:string;topic:string}[]>`SELECT id,language,topic FROM coincidence_questions WHERE prompt=${hindiPrompt}`;
      expect(hindi).toMatchObject({language:"hi",topic:"games"});
      expect((await app.inject({method:"POST",url:"/v1/admin/coincidence/status",headers,payload:{ids:[hindi!.id],status:"approved"}})).json().changed).toBe(1);
      const filtered=await app.inject({url:"/v1/admin/coincidence?status=approved&language=hi&topic=games",headers});
      expect(filtered.statusCode).toBe(200);
      expect(filtered.json().questions.some((row:{id:string})=>row.id===hindi!.id)).toBe(true);
      expect(filtered.json().questions.every((row:{language:string;topic:string})=>row.language==="hi"&&row.topic==="games")).toBe(true);
      const languageOrbit=randomUUID();orbits.push(languageOrbit);
      const languagePair=[players[1]!,players[2]!].sort();
      await prisma.orbit.create({data:{id:languageOrbit,player_a_id:languagePair[0]!,player_b_id:languagePair[1]!,started_on:new Date(),status:"active"}});
      expect((await prisma.$transaction(db=>assignCoincidence(db,languageOrbit,ids[1]!,ids[2]!)))?.id).toBe(hindi!.id);
      await prisma.orbit.update({where:{id:languageOrbit},data:{status:"ended",ended_on:new Date()}});
      const conversation=(orbit:string,index:number,payload?:object)=>app.inject({url:`/v1/orbits/${orbit}/conversation`,headers:signed[index],...(payload?{method:"POST" as const,payload}:{})});
      const first=(await conversation(orbits[0]!,0)).json();
      expect(first.questionId).toBe(picks[0]?.id);
      expect((await conversation(orbits[0]!,0,{action:"coincidence",answer:0,guess:0,consent:true,questionId:first.questionId})).statusCode).toBe(200);
      expect(rows.some(row=>row.id===first.questionId)).toBe(true);
      expect((await app.inject({method:"POST",url:"/v1/admin/coincidence/withdraw",headers,payload:{id:first.questionId,reason:"Isolated QA safety withdrawal"}})).json().changed).toBe(1);
      const replacement=(await conversation(orbits[0]!,1)).json();
      expect(replacement.questionId).not.toBe(first.questionId);
      expect(replacement.coincidence.peerSubmitted).toBe(false);
      expect((await conversation(orbits[0]!,0,{action:"coincidence",answer:0,guess:0,consent:true,questionId:first.questionId})).statusCode).toBe(409);
      const thirdOrbit=randomUUID();
      orbits.push(thirdOrbit);
      const pair=[players[1]!,players[2]!].sort();
      await prisma.orbit.create({data:{id:thirdOrbit,player_a_id:pair[0]!,player_b_id:pair[1]!,started_on:new Date(),status:"active"}});
      await prisma.$executeRaw`INSERT INTO coincidence_exposures(account_id,question_id) SELECT ${ids[1]!},id FROM coincidence_questions WHERE status='approved' ON CONFLICT DO NOTHING`;
      expect((await conversation(thirdOrbit,1)).json().coincidence).toBeNull();
      expect((await conversation(thirdOrbit,1,{action:"coincidence_shortage",consent:true})).json().chatReady).toBe(false);
      expect((await conversation(thirdOrbit,2,{action:"coincidence_shortage",consent:true})).json().chatReady).toBe(true);
      for(let i=0;i<10;i++){
        const attempted=await conversation(thirdOrbit,1,{action:"send",kind:"text",value:"I will make your life miserable",requestId:randomUUID()});
        expect(attempted.json().error).toBe("MESSAGE_HELD");
      }
      const throttled=await conversation(thirdOrbit,1,{action:"send",kind:"text",value:"I will make your life miserable",requestId:randomUUID()});
      expect(throttled.statusCode).toBe(429);
      expect(throttled.json().error).toBe("RATE_LIMITED");
      expect(await accountRestriction(prisma,ids[1]!)).toBeNull();
      const account = ids[0]!;
      await prisma.$transaction((db) =>
        restrictAccount(db, account, "first", orbits[0]!, "contact_attempt")
      );
      await prisma.$transaction((db) =>
        restrictAccount(db, account, "first", orbits[0]!, "contact_attempt")
      );
      expect(await accountRestriction(prisma, account)).toMatchObject({
        strikes: 1,
        banned: false,
      });
      await prisma.$transaction((db) =>
        restrictAccount(db, account, "second", orbits[1]!, "unsafe_text")
      );
      const second = await accountRestriction(prisma, account);
      expect(second?.strikes).toBe(2);
      expect(second!.muted_until!.getTime() - Date.now()).toBeGreaterThan(6 * 86400000);
      await prisma.$transaction((db) =>
        restrictAccount(db, account, "third", orbits[0]!, "unsafe_text")
      );
      expect(await accountRestriction(prisma, account)).toMatchObject({ strikes: 3, banned: true });
      expect((await app.inject({method:"POST",url:"/v1/admin/ops/chat-violations/review",headers,payload:{account,requestId:"third",action:"reverse",reason:"QA appeal accepted"}})).statusCode).toBe(200);
      expect(await accountRestriction(prisma,account)).toMatchObject({strikes:2,banned:false});
    } finally {
      await prisma.orbit.deleteMany({ where: { id: { in: orbits } } });
      await prisma.player.deleteMany({ where: { id: { in: players } } });
      await prisma.account.deleteMany({ where: { id: { in: ids } } });
      await prisma.$executeRaw`DELETE FROM coincidence_questions WHERE prompt LIKE ${prefix + "%"}`;
      if (oldSecret === undefined) delete process.env.ADMIN_OPS_SECRET;
      else process.env.ADMIN_OPS_SECRET = oldSecret;
      await app.close();
    }
  },
  60000
);
