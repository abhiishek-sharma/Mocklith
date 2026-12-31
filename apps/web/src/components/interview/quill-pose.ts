// Ordered to match the context values declared in design/quill/scene.rml.
export const QUILL_POSES = ["idle", "greeting", "thinking", "celebrating", "encouraging", "peeking", "presenting", "checkpoint"] as const;
export type QuillPose = typeof QUILL_POSES[number];
