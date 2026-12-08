# Publishing to GitHub

## 1. Create an empty repository

Create a new empty repository on GitHub. Do not initialize it with a README, license or `.gitignore`.

Suggested name:

```text
CodexWallpaper
```

## 2. Add the remote and push

Replace `YOUR_NAME` with your GitHub username:

```powershell
cd C:\Users\EVA\Documents\ChatGPT\Skill\CodexWallpaper
git remote add origin https://github.com/YOUR_NAME/CodexWallpaper.git
git push -u origin main
```

If the remote already exists:

```powershell
git remote set-url origin https://github.com/YOUR_NAME/CodexWallpaper.git
git push -u origin main
```

## 3. Create a tagged release

The CI workflow builds `CodexWallpaper-0.8.0.zip` and its SHA256 file automatically.

```powershell
git tag v0.8.0
git push origin v0.8.0
```

Alternatively, upload the local files from `dist/` on the GitHub Releases page.

## 4. Update check URL

After the repository exists, set `updateManifestUrl` in `config.default.json` to:

```text
https://raw.githubusercontent.com/YOUR_NAME/CodexWallpaper/main/update.json
```

Then update `update.json` for every release.