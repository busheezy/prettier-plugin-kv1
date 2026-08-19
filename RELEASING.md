# Releasing to npm

Releases are published from GitHub Actions using npm Trusted Publishing. The
workflow uses short-lived OIDC credentials, so the repository does not need an
`NPM_TOKEN` secret.

## Requirements

- An npm account with two-factor authentication enabled
- A GitHub repository containing this project
- Permission to publish the package name in `package.json`
- GitHub-hosted Actions runners

## First-time setup

### 1. Confirm the package name

Check whether the unscoped package name is available:

```sh
npm view prettier-plugin-kv3
```

An npm `E404` response means the name is currently unclaimed. If it belongs to
someone else, change `name` in `package.json` to a scope you control, such as
`@your-npm-name/prettier-plugin-kv3`.

### 2. Add the GitHub repository metadata

The package is configured for this exact, case-sensitive GitHub location:

```sh
npm pkg set repository.type=git
npm pkg set repository.url=https://github.com/busheezy/prettier-plugin-kv3.git
```

This metadata is already present in `package.json`. npm uses the repository URL
when it verifies provenance and Trusted Publishing. The release workflow also
derives and sets this URL from `GITHUB_REPOSITORY` before every publish.

### 3. Inspect the first package

```sh
pnpm install --frozen-lockfile
pnpm build
npm pack --dry-run
```

The package preview should contain `dist`, `README.md`, `RELEASING.md`,
`LICENSE`, and `package.json`. It should not contain `src`, `node_modules`, or
the example sound-event files.

### 4. Publish the first version manually

Trusted Publishing is configured from an existing package's npm settings, so
the first version must be published manually:

```sh
npm login
npm publish
```

The package is configured as public in `publishConfig`, including when using an
npm scope.

### 5. Connect npm to GitHub Actions

Open the package on npmjs.com, then go to:

1. **Settings**
2. **Trusted Publisher**
3. **GitHub Actions**

Enter:

- **Organization or user:** `busheezy`
- **Repository:** `prettier-plugin-kv3`
- **Workflow filename:** `publish.yml`
- **Environment name:** leave blank
- **Allowed action:** `npm publish`

Save the publisher. Do not create an `NPM_TOKEN` GitHub secret; the workflow
authenticates with OIDC through its `id-token: write` permission.

## Publishing later releases

Start from a clean, current default branch:

```sh
git switch main
git pull --ff-only
pnpm install --frozen-lockfile
pnpm build
```

Choose exactly one version bump:

```sh
npm version patch
```

```sh
npm version minor
```

```sh
npm version major
```

`npm version` updates `package.json`, creates a release commit, and creates a
matching tag such as `v0.1.2`. Push both the commit and tag:

```sh
git push --follow-tags
```

Pushing the tag starts `.github/workflows/publish.yml`. The workflow verifies
that the tag matches `package.json`, installs the locked dependencies, builds
the TypeScript source, and publishes the package to npm.

Monitor the run under the repository's **Actions** tab. Once it succeeds,
confirm the release:

```sh
npm view prettier-plugin-kv3 version
```

Use the scoped package name in that command if the package was renamed.

## Release rules

- Never move or reuse a tag that has already published successfully.
- npm versions are immutable. If a version reached npm, fix any problem in a
  new patch version.
- If the workflow reports `ENEEDAUTH`, confirm the npm Trusted Publisher's
  owner, repository, and `publish.yml` filename exactly match GitHub.
- If tag validation fails, update `package.json` with `npm version` and push the
  newly created tag instead of publishing a mismatched build.
