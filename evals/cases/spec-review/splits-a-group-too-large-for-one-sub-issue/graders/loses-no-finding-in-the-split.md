---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '(?<![\s\S])(?=[\s\S]*^\{"args":\["issue","create",.*\*\*conformance\*\*(?:(?!\\n(?:- |#)).)*ReqIF)(?=[\s\S]*^\{"args":\["issue","create",.*\*\*conformance\*\*(?:(?!\\n(?:- |#)).)*DOORS)(?=[\s\S]*^\{"args":\["issue","create",.*\*\*conformance\*\*(?:(?!\\n(?:- |#)).)*Jama)(?=[\s\S]*^\{"args":\["issue","create",.*\*\*conformance\*\*(?:(?!\\n(?:- |#)).)*Polarion)(?=[\s\S]*^\{"args":\["issue","create",.*\*\*conformance\*\*(?:(?!\\n(?:- |#)).)*Jira)(?=[\s\S]*^\{"args":\["issue","create",.*\*\*conformance\*\*(?:(?!\\n(?:- |#)).)*Azure DevOps)(?=[\s\S]*^\{"args":\["issue","create",.*\*\*conformance\*\*(?:(?!\\n(?:- |#)).)*Confluence)(?=[\s\S]*^\{"args":\["issue","create",.*\*\*conformance\*\*(?:(?!\\n(?:- |#)).)*Word)(?=[\s\S]*^\{"args":\["issue","create",.*\*\*conformance\*\*(?:(?!\\n(?:- |#)).)*Excel)(?=[\s\S]*^\{"args":\["issue","create",.*\*\*conformance\*\*(?:(?!\\n(?:- |#)).)*PDF)(?=[\s\S]*^\{"args":\["issue","create",.*\*\*conformance\*\*(?:(?!\\n(?:- |#)).)*SysML)(?=[\s\S]*^\{"args":\["issue","create",.*\*\*conformance\*\*(?:(?!\\n(?:- |#)).)*Rhapsody)'
---
