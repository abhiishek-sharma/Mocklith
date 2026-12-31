# Quill’s pose state machine

Open `scene.rml` with the Rive CLI to edit the state graph. Its `QuillContext` view model accepts a numeric `context` and fires the matching pose trigger when the state begins. The TypeScript pose order in `src/components/interview/quill-pose.ts` matches the trigger order in the graph.

From the web app directory, run `python3 design/quill/build.py` to write the script-free graph to `public/mascots/quill.riv`. The app runs it in the local Rive Web runtime. Three.js renders the 3D rig and interpolates its joints between poses. The peeking and presenting illustrations are static renders of the rig for first paint, canvas resize, and devices without WebGL. Regenerate them by running `node design/quill/render-fallbacks.mjs` with Mocklith running on port 3100. Other states fall back to the original felt illustration.
