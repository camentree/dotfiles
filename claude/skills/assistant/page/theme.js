const themeKey = 'work-page-theme'
const themeChoices = ['system', 'light', 'dark']
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)')
const savedTheme = () => {
  try {
    const saved = localStorage.getItem(themeKey)
    return themeChoices.includes(saved) ? saved : 'system'
  } catch (error) {
    return 'system'
  }
}
const applyTheme = () => {
  const choice = savedTheme()
  document.documentElement.dataset.theme = choice === 'system' ? (darkQuery.matches ? 'dark' : 'light') : choice
}
const chooseTheme = (choice) => {
  try { localStorage.setItem(themeKey, choice) } catch (error) {}
  applyTheme()
}
applyTheme()
darkQuery.addEventListener('change', applyTheme)
window.addEventListener('storage', (event) => { if (event.key === themeKey) applyTheme() })
