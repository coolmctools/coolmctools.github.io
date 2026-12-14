# CoolMCTools

[Open the Minecraft Java pack editor](https://coolmctools.github.io/)

Create an empty resource pack or datapack, or drop a pack ZIP into the editor. Only `pack.mcmeta` is generated automatically. Choose **+** beside the pack name for another project. Use **Pack settings** to choose a version or range, set an icon and preview the pack listing. Projects save in this browser. Export a ZIP to keep a separate copy. PNGs in that ZIP combine all visible layers.

## Blockbench

Open a model and choose **Blockbench**. Download the plugin and use **Plugins → Load Plugin from File** in Blockbench. Exchange Java model JSON using **File → Import from CoolMCTools** and **File → Export to CoolMCTools**. Keep the referenced textures in your pack. The 3D view shows local cuboids and textures. Use JSON for inherited geometry and advanced UVs.

## Compatibility

The version picker uses [Mojang’s Java manifest](https://piston-meta.mojang.com/mc/game/version_manifest_v2.json), [mcmeta](https://github.com/misode/mcmeta/tree/summary/versions), and [historical format changes](https://minecraft.wiki/w/Pack_format). Run `python scripts/versions.py` to refresh the bundled catalogue.

A range declares compatibility in [pack.mcmeta](https://www.minecraft.net/en-us/article/minecraft-java-edition-1-21-9). Common directories follow the target version. Check asset names, commands, recipes and model references in each target game. Versions before 1.20.2 read just one format.

## Development

Use Node.js 22.12+ and run `npm ci` followed by `npm run dev`. Run `npm run build` and `npm test` for catalogue and Chrome tests. The optional `npm run test:blockbench` uses the Windows installation or the executable specified by `BLOCKBENCH`. Pushes to main deploy through GitHub Pages.

Independent project. Not affiliated with Mojang or Microsoft.
