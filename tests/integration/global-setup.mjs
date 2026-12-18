import { startCluster } from "../../scripts/db/cluster.mjs";

/** @param {import("vitest/node").TestProject} project */
export default async function setup(project) {
  const cluster = await startCluster({ pgtap: false });
  project.provide("dbUrl", cluster.url);
  return async () => cluster.stop();
}
