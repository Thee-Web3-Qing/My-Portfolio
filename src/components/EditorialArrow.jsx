export default function EditorialArrow({ back = false }) {
  return (
    <svg className="hire-editorial-arrow" aria-hidden="true" focusable="false" width="13" height="13" viewBox="0 0 16 16" fill="none">
      <path d={back ? 'M13 8H3m0 0 4-4M3 8l4 4' : 'M4 12 12 4M5 4h7v7'} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
