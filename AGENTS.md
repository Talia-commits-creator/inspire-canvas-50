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
- Public avatar and logo signing lives in a server-only helper invoked after public RPC selection; it rechecks visibility and database ownership before issuing one-hour URLs so private storage stays private.
