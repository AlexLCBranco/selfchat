// Change operations in the cloud log. Ordinary operations are the PC's (store-core.js) and are
// validated by the same code. Two more exist only for changes too big for one record
// (imports and restores over 100 KB, spec item 15):
//   { op: "staged", stage, part, ops: [...] }        one part; has no effect on its own
//   { op: "stageCommit", stage, parts, partSeqs }   makes parts 0..parts-1 take effect at once
// A stage without its commit record never takes effect. SC-22c teaches store-core.js the same
// rule before the PC copy replays a cloud log.
import core from "../../store-core.js";
import { MAX_ID } from "./limits.js";

export { core };

const validId = value => typeof value === "string" && value.length > 0 && value.length <= MAX_ID;

export function validateStageId(id) {
  if (!validId(id) || !/^[A-Za-z0-9_.:-]+$/.test(id)) throw new Error("A staged change needs a simple id (letters, digits, _ . : -)");
}

// Ops a device may send in one ordinary change: the PC's operations, nothing else.
export function validateChange(ops) {
  core.validateOps(ops);
  return ops;
}

export function validateRecordOps(ops) {
  if (!Array.isArray(ops) || !ops.length) throw new Error("A record needs at least one operation");
  if (ops.length === 1 && ops[0]?.op === "staged") {
    const { stage, part, ops: inner } = ops[0];
    validateStageId(stage);
    if (!Number.isSafeInteger(part) || part < 0) throw new Error("A staged part needs a part number");
    core.validateOps(inner);
    return;
  }
  if (ops.length === 1 && ops[0]?.op === "stageCommit") {
    const { stage, parts, partSeqs } = ops[0];
    validateStageId(stage);
    if (!Number.isSafeInteger(parts) || parts < 1 || !Array.isArray(partSeqs) || partSeqs.length !== parts || !partSeqs.every(Number.isSafeInteger)) throw new Error("Invalid stage commit");
    return;
  }
  core.validateOps(ops);
}

// Rebuilds the current state from records, the way every device will: staged parts are held
// aside and applied only when their commit record arrives.
export function createProjection() {
  return { index: core.createIndex(), staged: new Map(), seq: 0 };
}

export function applyRecord(projection, record) {
  validateRecordOps(record.ops);
  const first = record.ops[0];
  if (first.op === "staged") {
    projection.staged.set(record.seq, first);
  } else if (first.op === "stageCommit") {
    const parts = first.partSeqs.map((seq, i) => {
      const part = projection.staged.get(seq);
      if (!part || part.stage !== first.stage || part.part !== i) throw new Error(`Stage ${first.stage} commit at record ${record.seq} names a missing part ${i}`);
      return part;
    });
    parts.forEach(part => part.ops.forEach(op => core.applyOpToIndex(projection.index, op)));
    first.partSeqs.forEach(seq => projection.staged.delete(seq));
  } else {
    record.ops.forEach(op => core.applyOpToIndex(projection.index, op));
  }
  projection.seq = record.seq;
  return projection;
}

export function projectRecords(records) {
  const projection = createProjection();
  records.forEach(record => applyRecord(projection, record));
  return projection;
}
