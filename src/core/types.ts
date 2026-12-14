/** A BVH node as it appears in the file's HIERARCHY section. */
export interface BVHNode {
  /** Position in document order (root = 0). */
  index: number;
  /** Joint name exactly as written in the file. Never rewritten by ops. */
  rawName: string;
  parentIndex: number | null;
  /** OFFSET tokens kept verbatim so a no-op save is byte-identical. */
  offsetText: [string, string, string];
  /** CHANNELS list in file order, e.g. ['Xrotation', 'Yrotation', 'Zrotation']. */
  channels: string[];
  /** Absolute index of this node's first channel in a motion row. */
  channelBase: number;
  /** Leading whitespace of the node's declaration line. */
  indent: string;
  isRoot: boolean;
  /** OFFSET tokens of this node's End Site, when it has one (raw, verbatim). */
  endSiteOffset?: [string, string, string];
}

/** Number formatting dialect recovered from the file. */
export interface CellFormat {
  mode: 'plain' | 'fixed';
  /** Digits after the decimal point. */
  decimals: number;
  /** Zero-padded width of the value without its sign ('fixed' mode). */
  pad: number;
  eol: '\n' | '\r\n';
}

/** Whole-file document. Motion lives in a flat frame-major array. */
export interface BVHDoc {
  nodes: BVHNode[];
  /** Raw lines preceding HIERARCHY ([GLOBALS] block, comments, blank lines). */
  globalsRaw: string[];
  hasGlobals: boolean;
  /** HIERARCHY section, verbatim. Never regenerated: ops do not touch it. */
  hierarchyRaw: string[];
  /** 'MOTION' plus the Frames:/Frame Time: lines, verbatim. */
  motionHeadRaw: string[];
  frameTimeText: string;
  frames: Float64Array;
  /** Motion lines as they appeared in the file (unmodified rows are re-emitted). */
  rawRows: string[];
  /** rawRows index to frame index; -1 for a blank line. */
  lineFrame: number[];
  /** Per-rawRows flag: true means re-render that row from `frames`. */
  dirty: boolean[];
  frameCount: number;
  totalChannels: number;
  /** Declared frame count from the Frames: line, if it differs from frameCount. */
  declaredFrames: number | null;
  format: CellFormat;
  /** False when the file could not be parsed cleanly: view only, no saving. */
  editable: boolean;
  warnings: string[];
  /** The file ended with a newline; keep it that way on write. */
  tailEol: boolean;
  /** Whitespace every motion row carries after its last token (' ' or ''). */
  rowEpilogue: string;
  /** Leading whitespace every motion row carries before its first token. */
  rowPrefix: string;
}

/** Inclusive range for one rotation axis, in degrees. */
export interface AxisRangeDeg {
  min: number;
  max: number;
}

/** Anatomical limits for one joint. Authoring layer only — SL clamps nothing. */
export interface JointLimitDef {
  x: AxisRangeDeg;
  y: AxisRangeDeg;
  z: AxisRangeDeg;
}

/** Every op returns a new document plus human-readable lines for the UI. */
export interface Result {
  doc: BVHDoc;
  report: string[];
}
