import * as push from "./routes/inbox.js";
import { ticketProof } from "./ticket-fixture.js";
import { expect, it, vi } from "vitest";
import { randomUUID, createHash } from "node:crypto";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { buildServer } from "./server.js";
import { prisma as db } from "./db/client.js";
import { signAccessToken } from "./auth/tokens.js";
import {
  FLOW,
  SCENE,
  newRule,
  week,
  monday,
  ticketDay,
  todayDropDate,
  streak,
  rarity,
  type TicketState,
} from "@oddly/shared";

it.each([false, true])(
  "private Drop, lock, Keep, Final Coincidence and chat without public writes (custom game %s)",
  async (custom) => {
    const app = await buildServer({ logger: false, underPressure: false });
    const secret = randomUUID(),
      lane = randomUUID(),
      drop = randomUUID(),
      players = [randomUUID(), randomUUID(), randomUUID()],
      accounts = players.map(() => randomUUID());
    const emails = players.map((p) => p + "@example.test");
    const questions = Array.from({ length: 5 }, () => randomUUID());
    const headers = { "x-admin-id": "qa", "x-admin-role": "owner", "x-admin-secret": secret };
    vi.stubEnv("ADMIN_OPS_SECRET", secret);
    let url = "";
    try {
      const cookies = await Promise.all(
        players.map(async (id, i) => {
          const emailHash = createHash("sha256").update(emails[i]!).digest("hex");
          await db.account.create({
            data: { id: accounts[i], google_sub: id, email_hash: emailHash, display_name: "QA" },
          });
          await db.player.create({
            data: {
              id,
              did: id,
              account_id: accounts[i],
              age_confirmed_at: new Date(),
              region: "NP",
              age_band: "18-24",
            },
          });
          return {
            oddly_at: await signAccessToken({
              accountId: accounts[i]!,
              displayName: "QA",
              emailHash,
            }),
          };
        })
      );
      await db.lane.create({
        data: {
          id: lane,
          slug: lane,
          name_key: "qa",
          description_key: "qa",
          status: "open",
          accent_token: "mint",
          icon_key: "test",
        },
      });
      await db.drop.create({
        data: {
          id: drop,
          lane_id: lane,
          drop_date: new Date(todayDropDate()),
          opens_at: new Date(),
          closes_at: new Date(),
          status: "live",
        },
      });
      await db.question.createMany({
        data: questions.map((id, i) => ({
          id,
          position: i + 1,
          lane_id: lane,
          drop_id: drop,
          type: "text" as const,
          payload: {
            prompt: "Pick one",
            options: [
              { value: "A", label: "A" },
              { value: "B", label: "B" },
            ],
          },
        })),
      });
      let edition: string | undefined;
      if (custom) {
        const startDay = monday(ticketDay(Date.now())) + 280;
        const rows = week(startDay);
        rows[0] = {
          ...rows[0]!,
          kind: FLOW,
          graph: {
            version: 1,
            nodes: [
              { id: 0, n: 1, op: "start", x: 0, y: 0, next: 1 },
              { id: 1, n: 2, op: "shift", x: 240, y: 0, next: 2 },
              { id: 2, n: 3, op: "lights", x: 480, y: 0, next: 3 },
              { id: 3, n: 1, op: "end", x: 720, y: 0 },
            ],
          },
        };
        rows[1] = {
          ...rows[1]!,
          kind: SCENE,
          scene: {
            version: 1,
            instructions: "Move and wait",
            objects: [{ name: "Token", shape: "\u2600", x: 0, y: 1 }],
            vars: [0, 0, 0],
            rules: [newRule, { ...newRule, event: "Wait", op: "Win", source: 0 }],
          },
          proofs: Array.from({ length: 5 }, (_, i) => [...Array(i).fill(1), 4]),
        };
        const [r] = await db.$queryRaw<
          { id: string }[]
        >`INSERT INTO ot_weeks(monday,games,actor,action) VALUES(${startDay},${JSON.stringify(rows)}::jsonb,${lane},'draft') RETURNING id::text`;
        edition = r!.id;
      }
      const payload = { lane, emails: emails.slice(0, 2), questions, edition };
      expect((await app.inject({ method: "POST", url: "/v1/admin/qa", payload })).statusCode).toBe(
        403
      );
      const start = await app.inject({ method: "POST", url: "/v1/admin/qa", headers, payload });
      expect(start.statusCode, start.body).toBe(200);
      url = "/v1/qa/" + start.json().id;
      const admin = async (action: string, more = {}) =>
        app.inject({
          method: "POST",
          url: url.replace("/qa/", "/admin/qa/"),
          headers,
          payload: { action, ...more },
        });
      const act = async (i: number, action: string, more = {}, code = 200) => {
        const res = await app.inject({
          method: "POST",
          url,
          cookies: cookies[i],
          payload: { action, day: 1, ...more },
        });
        expect(res.statusCode, res.body).toBe(code);
        return res.json();
      };
      await act(2, "join", {}, 409);
      await act(0, "join");
      await act(1, "join");
      if(!custom){
        const live=url+"/engine";
        const play=(i:number,payload?:object)=>app.inject({url:live,cookies:cookies[i],...(payload?{method:"POST",payload}:{method:"GET"})});
        expect((await play(2,{join:true})).statusCode).toBe(404);
        expect((await play(0,{join:true})).json().waiting).toBe(true);
        const ready=(await play(1,{join:true})).json();
        expect(ready.waiting).toBe(false);
        expect((await play(0)).json().startsAt).toBe(ready.startsAt);
        await new Promise(resolve=>setTimeout(resolve,2200));
        const send=(i:number,kind:string)=>play(i,{id:randomUUID(),event:{kind,tick:1,actor:1-i}});
        expect((await send(0,"right")).json().accepted).toBe(true);
        expect((await send(1,"left")).json().accepted).toBe(true);
        await new Promise(resolve=>setTimeout(resolve,180));
        expect((await play(0)).json().frame.result).toMatchObject({win:true,score:100});
        expect((await play(1)).json().frame.result).toMatchObject({win:true,score:100});
        expect((await play(0,{retry:ready.startsAt})).json()).toMatchObject({retryMine:true,frame:{result:{win:true}}});
        const again=(await play(1,{retry:ready.startsAt})).json();
        expect(again.startsAt).not.toBe(ready.startsAt);
        expect(again.frame.result).toBeNull();
        expect((await play(0)).json()).toMatchObject({startsAt:again.startsAt,retryMine:false});

        await admin("block",{pair:[0,1]});
        expect((await play(0)).statusCode).toBe(404);
        await admin("unblock",{pair:[0,1]});
      }

      vi.spyOn(push, "ready").mockReturnValue(true);
      const deliver = vi.spyOn(push, "send").mockResolvedValue(undefined);
      const device = {
        endpoint: "https://fcm.googleapis.com/test",
        keys: { auth: "a".repeat(22), p256dh: "b".repeat(87) },
      };
      await act(2, "pushTest", { device }, 409);
      for (const i of [0, 1])
        await act(i, "pushTest", { device: { ...device, endpoint: device.endpoint + i } });
      expect(deliver).toHaveBeenCalledTimes(2);
      const ticket = async (
        i: number,
        action: string,
        more = {},
        day = 1
      ): Promise<TicketState> => {
        const result = await act(i, "ticket", { day, ticket: { action, ...more } });
        return result.tickets;
      };
      const solve = async (i: number, day = 1) => {
        const { puzzle: p } = await ticket(i, "open", {}, day);
        if (custom && day === 1) expect(p.game?.kind).toBe(FLOW);
        if (custom && day === 2) {
          expect(p.game?.kind).toBe(SCENE);
          expect(p.game?.proofs).toBeUndefined();
          return ticket(i, "move", { day: p.day, proof: [1, 1, 4] }, day);
        }
        return ticket(i, "move", { day: p.day, proof: ticketProof(p, 2) }, day);
      };
      const [first] = await Promise.all([solve(0), solve(1)]);
      const td = first.puzzle.day;
      expect(rarity(first.pages[0]!)).toBeNull();
      expect((await solve(0)).pages[0]).toMatchObject({
        moves: 1,
        solved: 2,
        found: 2,
        paired: false,
      });
      await admin("block", { pair: [0, 1] });
      for (const i of [0, 1])
        expect((await ticket(i, "seek", { day: td, enabled: true })).pages[0]!.paired).toBe(false);
      await admin("unblock", { pair: [0, 1] });
      await Promise.all([0, 1].map((i) => ticket(i, "seek", { day: td, enabled: true })));
      for (const i of [0, 1])
        expect((await ticket(i, "open")).pages[0]).toMatchObject({
          paired: true,
          coincidence: false,
        });
      const answers = questions.map((question_id) => ({ question_id, type: "text", value: "A" }));
      await Promise.all([act(0, "submit", { answers }), act(1, "submit", { answers })]);
      await act(0, "keep", {}, 409);
      await admin("block", { pair: [0, 1] });
      expect((await act(0, "join")).result).toBeNull();
      await admin("unblock", { pair: [0, 1] });
      const lock = await admin("lock");
      expect(lock.json().pairs).toMatchObject([{ mutual: true, score: 1 }]);
      expect((await act(0, "join")).result.partner).toBe("Player 2");
      expect((await act(1, "join")).result.partner).toBe("Player 1");
      expect((await act(0, "keep")).orbit).toBe(false);
      expect((await act(1, "keep")).orbit).toBe(true);
      expect((await act(0,"message",{messageKind:"sticker",messageValue:"wave"})).trustLevel).toBe(0);
      await act(0,"message",{messageKind:"phrase",messageValue:"hello"},409);
      const paired = await ticket(0, "open");
      expect(paired.pages[0]!.coincidence).toBe(true);
      const half = { day: td, orbit: paired.coop[0]!.id };
      await ticket(0, "half", half);
      expect((await ticket(1, "open")).coop[0]!.received).toBeNull();
      await ticket(1, "half", half);
      for (const i of [0, 1]) {
        const received = (await ticket(i, "open")).coop[0]!.received!;
        expect(
          (await ticket(i, "half", { ...half, answer: (received + 1) % 5 })).coop[0]!.answered
        ).toBe(false);
        await ticket(i, "half", { ...half, answer: received });
      }
      for (const i of [0, 1]) expect((await ticket(i, "open")).pages[0]!.together).toBe(true);
      await admin("block", { pair: [0, 1] });
      expect((await ticket(1, "open")).coop).toEqual([]);
      await admin("unblock", { pair: [0, 1] });
      await act(0, "confirm", {}, 409);
      expect((await act(0, "coincidence", { answer: 0, guessChoice: 1, consentEnabled: true })).coincidence.theirs).toBeNull();
      expect((await act(1, "join")).coincidence.theirs).toBeNull();
      await act(0,"message",{messageKind:"text",messageValue:"Hello"},409);
      await act(0, "chat", { sticker: "wave" }, 409);
      const result = await act(1, "coincidence", { answer: 0, guessChoice: 1, consentEnabled: true });
      expect(result.ready).toBe(true);
      expect(result.coincidence.hits).toBe(0);
      expect(result.trustLevel).toBe(2);
      expect(result.accuracy).toBe(0);
      expect(result.sync).toBe(0);
      expect(result.syncConfidence).toBe("developing");
      const [approved]=await db.$queryRaw<{count:number}[]>`SELECT count(*)::int AS count FROM coincidence_questions WHERE status='approved' AND prompt=${result.coincidence.question}`;
      expect(approved?.count).toBeGreaterThan(0);
      await act(0,"message",{messageKind:"text",messageValue:"Hello"});
      const notices = deliver.mock.calls.map((c) => c[2]?.body);
      for (const event of [
        "Hidden Twin found",
        "Your mutual Twin is ready",
        "Mutual Keep confirmed",
        "A cooperative half arrived",
        "Cooperative ticket complete",
        "Chat unlocked",
      ])
        expect(notices.filter((n) => n === "Private QA - " + event)).toHaveLength(2);
      expect((await act(0, "pushOff")).alerts).toBe(false);
      await act(0, "chat", { sticker: "wave" });
      expect((await act(1, "join")).messages[0].key).toBe("wave");
      await act(0, "capsule", { choice: 1 });
      await admin("advance");
      const next = await solve(0, 2);
      expect(
        streak(
          next.pages.map((p) => p.day),
          td + 1
        )
      ).toBe(2);
      await solve(1, 2);
      for(const day of [2,3]){
        if(day===3)await admin("advance");
        await act(0,"submit",{answers,day});await act(1,"submit",{answers,day});await admin("lock");
      }
      expect((await act(0,"join")).qualifying).toBe(true);
      expect((await act(1,"join")).trustLevel).toBe(2);
      await act(0,"message",{day:3,messageKind:"text",messageValue:"We did it!"});
      expect((await act(1,"join")).messages.some((m:{body?:string})=>m.body==="We did it!")).toBe(true);
      if(process.env.ODDLY_QA_BROWSER_URL&&!custom){
        const requireWeb=createRequire(resolve(process.cwd(),"../../apps/web/package.json"));
        const {chromium}=requireWeb("@playwright/test");
        const browser=await chromium.launch({channel:"chrome",headless:true});
        try{
          const pages=await Promise.all([0,1].map(async i=>{
            const context=await browser.newContext(i===0?{viewport:{width:1366,height:768}}:{viewport:{width:390,height:740},isMobile:true,hasTouch:true});
            const page=await context.newPage();
            await page.route("**/v1/**",async(route:any)=>{
              const request=route.request(),target=new URL(request.url());
              const response=await app.inject({url:target.pathname+target.search,method:request.method(),cookies:cookies[i],...(request.method()==="POST"?{payload:request.postDataJSON()}:{} )});
              await route.fulfill({status:response.statusCode,contentType:"application/json",body:response.body});
            });
            await page.goto(process.env.ODDLY_QA_BROWSER_URL+url.replace("/v1/qa/","/qa/"));
            await page.getByLabel("QA message").waitFor({timeout:15000});
            expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
            return page;
          }));
          for(const [index,page] of pages.entries()){
            const note=index===0?"Desktop says hello!":"Mobile says hello!";
            await page.getByLabel("QA message").fill(note);
            await page.getByRole("button",{name:"Send QA message"}).click();
            await page.getByText(note,{exact:false}).last().waitFor({timeout:10000});
            await pages[1-index].reload();
            await pages[1-index].getByText(note,{exact:false}).last().waitFor({timeout:15000});
          }
          const moderationCase="I will make your life miserable";
          await pages[1].getByLabel("QA message").fill(moderationCase);
          await pages[1].getByRole("button",{name:"Send QA message"}).click();
          const reviewNotice=pages[1].getByText("Private QA ML review hold; no confirmed strike.");
          await reviewNotice.waitFor({timeout:10000});
          await pages[1].getByRole("button",{name:"Refresh",exact:true}).click();
          await reviewNotice.waitFor({timeout:10000});
          await pages[0].reload();
          await pages[0].getByLabel("QA message").waitFor({timeout:15000});
          expect(await pages[0].getByText(moderationCase,{exact:true}).count()).toBe(0);
        }finally{await browser.close()}
      }
      const held=await act(1,"message",{day:3,messageKind:"text",messageValue:"I will make your life miserable"},409);
      expect(held.code).toBe("QA_CHAT_SAFETY");
      expect(held.message).toContain("ML review hold");
      expect((await act(1,"join")).safetyRestriction).toBeNull();
      await act(1,"message",{day:3,messageKind:"text",messageValue:"Email me a@example.com"},409);
      expect((await act(1,"join")).safetyRestriction).toMatchObject({strikes:1,untilDay:4,permanent:false});
      const [publicChanges]=await db.$queryRaw<{sanctions:number;violations:number;exposures:number}[]>`SELECT (SELECT count(*)::int FROM account_chat_sanctions WHERE account_id=ANY(${accounts}::text[])) AS sanctions,(SELECT count(*)::int FROM account_chat_violations WHERE account_id=ANY(${accounts}::text[])) AS violations,(SELECT count(*)::int FROM coincidence_exposures WHERE account_id=ANY(${accounts}::text[])) AS exposures`;
      expect(publicChanges).toEqual({sanctions:0,violations:0,exposures:0});
      await act(1,"textConsent",{day:3,consentEnabled:false});
      await act(0,"message",{day:3,messageKind:"text",messageValue:"Hello"},409);
      await admin("advance", { days: 5 });
      const gap = await solve(0, 8);
      expect(
        streak(
          gap.pages.map((p) => p.day),
          td + 7
        )
      ).toBe(1);
      expect(
        await db.$queryRaw`SELECT account FROM hidden_tickets WHERE account=ANY(${accounts}::text[])`
      ).toEqual([]);
      await act(0, "submit", { answers, day: 8 });
      await act(1, "submit", { answers, day: 8 });
      await admin("lock");
      expect((await act(1, "join")).capsules).toHaveLength(1);
      expect(await db.submission.count({ where: { drop_id: drop } })).toBe(0);
      expect(await db.match.count({ where: { drop_id: drop } })).toBe(0);
      expect(await db.orbit.count({ where: { player_a_id: { in: players } } })).toBe(0);
      await admin("reset");
      await act(0, "join", {}, 409);
    } finally {
      if (custom) await db.$executeRaw`DELETE FROM ot_weeks WHERE actor=${lane}`;
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
      await db.question.deleteMany({ where: { drop_id: drop } });
      await db.drop.deleteMany({ where: { id: drop } });
      await db.lane.deleteMany({ where: { id: lane } });
      await db.player.deleteMany({ where: { id: { in: players } } });
      await db.account.deleteMany({ where: { id: { in: accounts } } });
      await app.close();
    }
  },
  120000
);
