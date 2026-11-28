import { describe, it } from "mocha";
import expect from "expect";
import { Vec3 } from "vec3";
import { AABB } from "@nxg-org/mineflayer-util-plugin";
import { BotcraftPhysics } from "../../../src/physics/engines/botcraft";
import { createFlatWorld, loadMcData } from "../../helpers/unit/botcraftTestSupport";

/**
 * getSurroundingBBs caches collision shapes per block state id when the world can give the state id cheaply. The boxes must be the
 * same as the ones built from full blocks.
 */
const SHAPED_BLOCKS = ["oak_stairs", "stone_brick_stairs", "oak_slab", "stone_slab", "oak_fence", "cobblestone_wall", "glass_pane", "snow", "oak_trapdoor"];

const boxKey = (bbs: AABB[]) =>
  bbs
    .map((bb) => [bb.minX, bb.minY, bb.minZ, bb.maxX, bb.maxY, bb.maxZ].join(","))
    .sort()
    .join(";");

for (const version of ["1.12.2", "1.17.1"]) {
  describe(`collision shape cache (${version})`, () => {
    it("gives the same boxes as full blocks", () => {
      const { mcData } = loadMcData(version);
      const world = createFlatWorld(version, 60);
      // deterministic pseudo random
      let seed = 12345;
      const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
      for (let i = 0; i < 400; i++) {
        const name = SHAPED_BLOCKS[Math.floor(rand() * SHAPED_BLOCKS.length)];
        const def = mcData.blocksByName[name] as any;
        if (!def) continue;
        const states = def.maxStateId != null ? def.maxStateId - def.minStateId + 1 : 16;
        const pos = new Vec3(Math.floor(rand() * 12), 60 + Math.floor(rand() * 4), Math.floor(rand() * 12));
        world.setOverrideBlock(pos, def.id, Math.floor(rand() * states));
      }
      const withStateIds = {
        getBlock: (pos: Vec3) => world.getBlock(pos),
        getBlockStateId: (pos: Vec3) => {
          const block = world.getBlock(pos) as any;
          return block.stateId ?? (block.type << 4) | block.metadata;
        },
      };
      const plain = new BotcraftPhysics(mcData);
      const cached = new BotcraftPhysics(mcData);
      let nonEmpty = 0;
      for (let i = 0; i < 300; i++) {
        const x = rand() * 12, y = 59 + rand() * 5, z = rand() * 12;
        const query = new AABB(x - 0.3, y, z - 0.3, x + 0.3, y + 1.8, z + 0.3);
        const expected = boxKey(plain.getSurroundingBBs(query, world));
        expect(boxKey(cached.getSurroundingBBs(query, withStateIds))).toBe(expected);
        if (expected.length > 0) nonEmpty++;
      }
      expect(nonEmpty).toBeGreaterThan(100);
    });
  });
}
