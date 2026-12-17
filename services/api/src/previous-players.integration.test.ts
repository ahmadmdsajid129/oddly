import { it, expect, vi } from "vitest";
import { countPlayers, previousPlayers } from "./routes/previous-players.js";
import { prisma } from "./db/client.js";

it("collapses 1000 concurrent reads and rotates at the next Drop", async () => {
  const load = vi.fn(async (_day: string) => 23);
  const read = previousPlayers(load);
  const today = new Date("2026-12-17");
  expect(await Promise.all(Array.from({ length: 1000 }, () => read(today)))).toEqual(
    Array(1000).fill(23)
  );
  expect(load).toHaveBeenCalledTimes(1);
  expect(load).toHaveBeenCalledWith("2026-12-16");
  await read(new Date("2026-12-18"));
  expect(load).toHaveBeenCalledTimes(2);
});
it("suppresses failed counts without hammering storage", async () => {
  const load = vi.fn(async () => {
    throw Error();
  });
  const read = previousPlayers(load);
  expect(await read(new Date())).toBeNull();
  await read(new Date());
  expect(load).toHaveBeenCalledTimes(1);
});
it.skipIf(!process.env.DATABASE_URL?.includes("oddly_pairing_qa"))(
  "counts distinct accounts and guests across lanes",
  async () => {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`CREATE TEMP TABLE submissions(player_id text,drop_date date default '2026-12-16',is_bot_flagged boolean default false,is_synthetic boolean default false) ON COMMIT DROP`;
      await tx.$executeRaw`CREATE TEMP TABLE players(id text,account_id text,is_synthetic boolean) ON COMMIT DROP`;
      await tx.$executeRaw`CREATE TEMP TABLE accounts(id text,deleted_at timestamp) ON COMMIT DROP`;
      await tx.$executeRaw`INSERT INTO accounts VALUES ('a',null),('d',now())`;
      await tx.$executeRaw`INSERT INTO players VALUES ('1','a',false),('2','a',false),('a',null,false),('3',null,true),('4','d',false),('5',null,false)`;
      await tx.$executeRaw`INSERT INTO submissions(player_id) VALUES ('1'),('2'),('a'),('a'),('3'),('4')`;
      await tx.$executeRaw`INSERT INTO submissions VALUES ('5',default,true,false),('5',default,false,true),('5','2026-12-17',false,false)`;
      expect(await countPlayers(tx, "2026-12-16")).toBe(2);
    });
  }
);
