# CoolMCTools

[Open the Minecraft Java pack editor](https://coolmctools.github.io/packs/)

Create an empty resource pack or datapack, or drop a pack ZIP into the editor. Only `pack.mcmeta` is generated automatically. Choose **+** beside the pack name for another project. Use **Pack settings** to choose a version or range, set an icon and preview the pack listing. Projects save in this browser. Export a ZIP to keep a separate copy. PNGs in that ZIP combine all visible layers.

## Cape Editor

[Open the Cape Editor](https://coolmctools.github.io/capes/) to paint a blank cape or drop in a PNG. Import a 64 × 32 texture, a 22 × 17 layout, or a 10 × 16 outside design at up to 16 times the base resolution. **Wrap** mirrors the outside onto the lining and replaces the four edges of the current layer. Choose **Full texture** to edit the entire sheet. Drag the preview to turn it or toggle **Model** to see the fit.

Click the cape name to rename, duplicate, switch or delete local drafts. **Export PNG** combines visible layers for compatible tools and mods. The editor cannot equip capes on Minecraft accounts.

## Blockbench

1. In CoolMCTools, open a model and choose **Blockbench**. Download the plugin and **Model with textures**.
2. In Blockbench, use **Plugins → Load Plugin from File** to load the script. Use **File → Import from CoolMCTools** to open the `.cmtmodel` file or Java JSON.
3. In **Tools**, choose **CoolMCTools · Cube tools** for transforms or **CoolMCTools · Texture cubes** to create a texture, import a PNG or apply a project texture. Choose all cubes or the selection, pick faces and optionally open Paint.
4. Use **File → Export to CoolMCTools with textures**. Import that file into a resource pack. Existing textures are kept unless you choose to replace them.

The web editor also imports Java cube projects in `.bbmodel` format. Embed PNGs in the project to include them. Use Blockbench to convert meshes, animated models or rotated groups to Java cuboids first. Pack ZIPs contain standard Java model JSON and PNGs.

In the web editor, use **V** to move, **S** to resize, **R** to rotate, **P** to move the pivot and **N** to snap two corners together. Click a face, then **Texture** to change its PNG or UV coordinates. **Edit pixels** opens the texture in the pixel editor.

## Compatibility

The version picker uses [Mojang’s Java manifest](https://piston-meta.mojang.com/mc/game/version_manifest_v2.json), [mcmeta](https://github.com/misode/mcmeta/tree/summary/versions), and [historical format changes](https://minecraft.wiki/w/Pack_format). Run `python scripts/versions.py` to refresh the bundled catalogue.

A range declares compatibility in [pack.mcmeta](https://www.minecraft.net/en-us/article/minecraft-java-edition-1-21-9). Common directories follow the target version. Check asset names, commands, recipes and model references in each target game. Versions before 1.20.2 read just one format.

## Development

Use Node.js 22.12+ and run `npm ci` followed by `npm run dev`. Run `npm run build` and `npm test` for catalogue and Chrome tests. Run `npm run test:scales` for display scaling. The optional `npm run test:models` tests model exchange and uses the Windows installation or the executable specified by `BLOCKBENCH`. Pushes to main deploy through GitHub Pages.

Independent project. Not affiliated with Mojang or Microsoft.
