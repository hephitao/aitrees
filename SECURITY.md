# Security

Please don't open a public issue for a security problem.

Use GitHub's private form instead: open the **Security** tab of this repository and choose **Report a vulnerability**. Tell us what an attacker could do and how to reproduce it.

AITREES is a static site with no accounts and no server, so the parts that matter most are:

- Text from outside sources ending up as code in a page.
- The workflows in `.github/workflows` and what they are allowed to do.
- A dependency with a known problem that affects the published site.

Only the latest version on the default branch gets fixes. Wrong data about a model isn't a security problem; use the "Wrong data" issue form for that.
