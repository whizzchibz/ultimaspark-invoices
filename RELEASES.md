# Staging releases

Submit changes to main through a pull request. Run npm ci and npm test locally first. GitHub checks main and promotes the exact passing commit to staging by fast-forward. Never push directly to staging. Cloudflare Pages should track staging and publish only public. Until connected, the branch is ready for deployment but does not publish on its own.

For a numbered release update package.json and package-lock.json, document the change in CHANGELOG.md and tag the verified staging commit with v followed by the package version. Tag pushes validate the version. To roll back, revert the change on main and let checks promote the revert. Schema changes require separate review. No production target is configured.
