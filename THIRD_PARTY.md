# Distribution notices

The MIT license covers original project work. The build copies LICENSE.txt and assembles THIRD_PARTY.txt inside the extension from installed package licenses and [additional notices](licenses/NOTICES.txt).

| Bundled component | Terms |
| --- | --- |
| React, React DOM, scheduler, fflate and KaTeX | MIT, including upstream copyright notices |
| Lucide React icons and Feather-derived portions | ISC and MIT |
| KaTeX fonts, including embedded copies | [SIL OFL 1.1](licenses/OFL-1.1.txt), reserved names listed in the notices |
| KaTeX mhchem adaptation and upstream MathJax code | MIT and [Apache 2.0](licenses/Apache-2.0.txt) |

Keep both text files with redistributions. Build and test tools have separate licenses in their packages. They are not shipped as a dependency tree. Review changes to the lockfile and bundled output before each release.

The extension icon is drawn by scripts/icons.mjs. Screenshots use a synthetic conversation, generated graph and simulated intensity field. The chemistry fixture is a rendered equation. Sample exports are test outputs. Product names belong to their respective owners.
