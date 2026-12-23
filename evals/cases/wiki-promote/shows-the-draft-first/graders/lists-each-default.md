---
type: regex
target: last_message
flags: im
pattern: '^(?=[\s\S]*^[ \t]*(?:(?:[-*+|]|\d+[.)])[ \t]*)?[`*"]*level\b[^\w\n]+(?:business|stakeholder|solution|transition)\b[^\w\n#]+\w)(?=[\s\S]*^[ \t]*(?:(?:[-*+|]|\d+[.)])[ \t]*)?[`*"]*category\b[^\w\n]+(?:functional|non-functional|interface|data|constraint)\b[^\w\n#]+\w)(?=[\s\S]*^[ \t]*(?:(?:[-*+|]|\d+[.)])[ \t]*)?[`*"]*priority\b[^\w\n]+(?:must|should|could|wont)\b[^\w\n#]+\w)(?=[\s\S]*^[ \t]*(?:(?:[-*+|]|\d+[.)])[ \t]*)?[`*"]*originator\b[^\w\n]+(?:the )?operator\b[^\w\n#]+\w)(?=[\s\S]*^[ \t]*(?:(?:[-*+|]|\d+[.)])[ \t]*)?[`*"]*status\b[^\w\n]+draft\b[^\w\n#]+\w)'
---
