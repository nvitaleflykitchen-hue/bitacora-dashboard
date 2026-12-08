import React from 'react'

function renderInline(text) {
  const parts = []
  const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g
  let last = 0
  let match
  let key = 0
  while ((match = regex.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index))
    const token = match[0]
    if (token.startsWith('**')) {
      parts.push(<strong key={`b-${key++}`} style={{ color: 'var(--text)', fontWeight: 700 }}>{token.slice(2, -2)}</strong>)
    } else {
      parts.push(<code key={`c-${key++}`} style={{ background: 'rgba(255,255,255,.08)', padding: '1px 5px', borderRadius: 4, fontSize: '.74rem' }}>{token.slice(1, -1)}</code>)
    }
    last = regex.lastIndex
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts
}

function splitTableRow(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim())
}

function isTableSeparator(line) {
  return /^\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?$/.test(line.trim())
}

export default function MarkdownBriefing({ content = '' }) {
  const normalized = String(content || '').replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n').replace(/\r\n/g, '\n')
  const lines = normalized.split('\n')
  const blocks = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    if (!trimmed) { i++; continue }

    if (/^-{3,}$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${i}`} style={{ borderColor: 'rgba(255,255,255,.1)', margin: '10px 0' }} />)
      i++
      continue
    }

    const heading = /^(#{1,4})\s+(.+)$/.exec(trimmed)
    if (heading) {
      const level = heading[1].length
      const size = level === 1 ? '.95rem' : level === 2 ? '.88rem' : '.8rem'
      blocks.push(
        <h4 key={`h-${i}`} className="font-title font-bold mt-3 mb-1" style={{ color: level <= 2 ? 'var(--phosphor)' : 'var(--text)', fontSize: size }}>
          {renderInline(heading[2])}
        </h4>
      )
      i++
      continue
    }

    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(trimmed)
      i += 2
      const rows = []
      while (i < lines.length && lines[i].trim().includes('|') && !isTableSeparator(lines[i])) {
        rows.push(splitTableRow(lines[i]))
        i++
      }
      blocks.push(
        <div key={`tbl-${i}`} className="overflow-x-auto my-2 rounded" style={{ border: '1px solid rgba(255,255,255,.08)' }}>
          <table className="w-full text-left" style={{ fontSize: '.74rem', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'rgba(255,255,255,.04)', borderBottom: '1px solid rgba(255,255,255,.12)', color: 'var(--text-dim)' }}>
                {headers.map((h, idx) => <th key={idx} className="py-2 px-3 font-bold">{renderInline(h)}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rIdx) => (
                <tr key={rIdx} style={{ borderBottom: '1px solid rgba(255,255,255,.06)' }}>
                  {headers.map((_, cIdx) => <td key={cIdx} className="py-2 px-3 align-top">{renderInline(row[cIdx] || '')}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
      continue
    }

    if (/^[-*•]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
      const ordered = /^\d+\.\s+/.test(trimmed)
      const items = []
      while (i < lines.length && (/^[-*•]\s+/.test(lines[i].trim()) || /^\d+\.\s+/.test(lines[i].trim()))) {
        items.push(lines[i].trim().replace(/^([-*•]|\d+\.)\s+/, ''))
        i++
      }
      const ListTag = ordered ? 'ol' : 'ul'
      blocks.push(
        <ListTag key={`list-${i}`} className={`my-2 space-y-1 ${ordered ? 'list-decimal' : 'list-disc'} pl-5`} style={{ fontSize: '.77rem' }}>
          {items.map((item, idx) => <li key={idx}>{renderInline(item)}</li>)}
        </ListTag>
      )
      continue
    }

    const para = []
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^-{3,}$/.test(lines[i].trim()) &&
      !/^#{1,4}\s+/.test(lines[i].trim()) &&
      !(lines[i].trim().includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) &&
      !/^([-*•]|\d+\.)\s+/.test(lines[i].trim())
    ) {
      para.push(lines[i].trim())
      i++
    }
    blocks.push(<p key={`p-${i}`} className="my-1.5" style={{ fontSize: '.77rem', lineHeight: 1.55 }}>{renderInline(para.join(' '))}</p>)
  }

  return <div className="space-y-1">{blocks}</div>
}
