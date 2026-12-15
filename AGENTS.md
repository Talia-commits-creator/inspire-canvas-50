<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Retain monetisation page bodies behind route-level redirects; removing core-workspace subscription consumers keeps future billing code intact without invoking it during ordinary journeys.
- Public media URLs point to an access-controlled server route; every request rechecks database ownership and public visibility, streams without caching, and never exposes its internal storage signing URL.
- Free-tier capacity and booking approval rules are enforced by database triggers as well as RLS so direct writes and concurrent requests cannot bypass them.
