import {
  type KeyboardEvent as ReactKeyboardEvent,
  useState,
  useEffect,
  useRef,
  useLayoutEffect,
  Suspense,
  useSyncExternalStore,
} from 'react'
import {
  Star,
  Clock3,
  LayoutGrid,
  Settings2,
  Moon,
  Sun,
  Search,
  X,
  ArrowDownWideNarrow,
  List,
  ChevronDown,
  ShieldCheck,
  Menu,
  Check,
  SearchX,
  Trash2,
  LoaderCircle,
  Settings,
  Monitor,
  ArrowUp,
  PanelLeftClose,
  PanelLeftOpen,
  Link2,
  ListOrdered,
} from 'lucide-react'
import { catalog, groups, toolById, type Tool, type Section } from './catalog'
import { useOfflineState } from './offline'
import { useChoice, useFlag, useList } from './storage'
import { ToolIcon } from './Icon'
import { Modal, ToolBoundary } from './Modal'
import { copyText, toast, Toaster } from './ui'
import { FavoriteManager } from './FavoriteManager'
import { filterTools, sortOptions } from './search'

const sections = [
  { id: 'all', label: '全部工具', icon: LayoutGrid },
  { id: 'favorite', label: '我的收藏', icon: Star },
  { id: 'recent', label: '最近使用', icon: Clock3 },
  ...groups,
] as const
const themes = ['system', 'light', 'dark'] as const
const isMac = /mac|iPhone|iPad/i.test(navigator.platform)
const systemDark = window.matchMedia('(prefers-color-scheme: dark)')
function subscribeDark(fn: () => void) {
  systemDark.addEventListener('change', fn)
  return () => systemDark.removeEventListener('change', fn)
}

function route() {
  const [, tab, slug] = location.hash.split('/')
  const tool = tab === 'tool' ? toolById.get(slug) : undefined
  const section =
    sections.find(
      (s) => s.id === (tool || tab === 'settings' || tab === 'manage' ? history.state?.parent : tab),
    ) ?? sections[0]
  return { tool, section, settings: tab === 'settings', managing: tab === 'manage' }
}

function Favorite({ tool, active, toggle }: { tool: Tool; active: boolean; toggle: () => void }) {
  const label = (active ? '取消收藏' : '收藏') + tool.name
  return (
    <button
      className="favorite icon-btn"
      aria-label={label}
      title={label}
      aria-pressed={active}
      onClick={toggle}
    >
      <Star size={18} strokeWidth={1.8} fill={active ? 'currentColor' : 'none'} />
    </button>
  )
}

function Launcher({
  tool,
  open,
  saved,
  toggle,
}: {
  tool: Tool
  open: () => void
  saved: boolean
  toggle: () => void
}) {
  return (
    <article className="tool-card">
      <button className="launch" aria-label={tool.name} onClick={open}>
        <ToolIcon tool={tool} />
        <span className="card-text">
          <strong>{tool.name}</strong>
          <span>{tool.desc}</span>
        </span>
        <span className="group-name">{tool.category}</span>
      </button>
      <Favorite tool={tool} active={saved} toggle={toggle} />
    </article>
  )
}

export default function App() {
  const offline = useOfflineState()
  const [{ tool, section, settings, managing }, setRoute] = useState(route)
  const [favorites, setFavorites] = useList('favorites')
  const [recent, setRecent] = useList('recent')
  const [remember, setRemember] = useFlag('remember', true)
  const [theme, setTheme] = useChoice('theme', themes)
  const [view, setView] = useChoice('view', ['grid', 'list'] as const)
  const [sort, setSort] = useChoice('sort', sortOptions)
  const [collapsed, setCollapsed] = useFlag('collapsed', false)
  const [drawer, setDrawer] = useState(false)
  const [query, setQuery] = useState('')
  const [backTop, setBackTop] = useState(false)
  const [confirm, setConfirm] = useState<'recent' | 'favorite' | 'draft'>()
  const search = useRef<HTMLInputElement>(null)
  const prefersDark = useSyncExternalStore(subscribeDark, () => systemDark.matches)
  const dark = theme === 'system' ? prefersDark : theme === 'dark'
  const toggleTheme = () => setTheme(dark ? 'light' : 'dark')
  const searching = !!query.trim()
  const showRecent = section.id === 'recent' && !searching
  const showFavorites = section.id === 'favorite' && !searching
  const items = filterTools(
    query,
    section.id,
    favorites,
    recent,
    showRecent || showFavorites ? sortOptions[0] : sort,
  )
  const modal = !!tool || settings || managing

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', dark ? '#10141e' : '#f6f8fc')
  }, [dark])

  useEffect(() => {
    document.title = [
      tool?.name || (settings ? '偏好设置' : managing ? '管理收藏' : section.label),
      '轻屿工具箱',
    ].join(' · ')
    if (tool && remember && recent[0] !== tool.id) {
      setRecent([tool.id, ...recent.filter((id) => id !== tool.id)])
    }
  }, [tool, section, settings, managing])

  useEffect(() => {
    const sync = () => {
      setRoute(route())
      setDrawer(false)
      setConfirm(undefined)
    }
    const scroll = () => setBackTop(window.scrollY > 500)
    const resize = () => {
      if (window.innerWidth > 800) setDrawer(false)
    }
    window.addEventListener('popstate', sync)
    window.addEventListener('scroll', scroll, { passive: true })
    window.addEventListener('resize', resize)
    return () => {
      window.removeEventListener('popstate', sync)
      window.removeEventListener('scroll', scroll)
      window.removeEventListener('resize', resize)
    }
  }, [])

  useEffect(() => {
    const keydown = (e: KeyboardEvent) => {
      if (modal || e.isComposing) return
      if (
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') ||
        (e.key === '/' && document.activeElement !== search.current)
      ) {
        e.preventDefault()
        setDrawer(false)
        requestAnimationFrame(() => {
          search.current?.focus()
          search.current?.select()
        })
      }
      if (e.key === 'Escape') {
        if (drawer) setDrawer(false)
        else {
          setQuery('')
          search.current?.blur()
        }
      }
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  }, [modal, drawer])

  function navigateCards(e: ReactKeyboardEvent<HTMLDivElement>) {
    if (
      !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key) ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey
    )
      return
    const cards = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('.launch')]
    const index = cards.findIndex((c) => c === e.target)
    if (index === -1) return
    e.preventDefault()
    const columns = getComputedStyle(e.currentTarget).gridTemplateColumns.split(' ').length
    const next = {
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      ArrowDown: index + columns,
      ArrowUp: index - columns,
      Home: 0,
      End: cards.length - 1,
    }[e.key]!
    if (next < 0) search.current?.focus()
    else cards[Math.min(next, cards.length - 1)]?.focus()
  }
  function share(id: string) {
    const url = new URL(location.pathname, location.origin)
    url.hash = '/tool/' + id
    void copyText(url.href)
  }
  function select(tab: Section) {
    setQuery('')
    setConfirm(undefined)
    setDrawer(false)
    if (tab !== section.id || modal) history.pushState({}, '', tab === 'all' ? '#/' : '#/' + tab)
    setRoute(route())
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  function open(id?: string) {
    setDrawer(false)
    setConfirm(undefined)
    history.pushState(
      { parent: section.id },
      '',
      id === 'manage' ? '#/manage' : id ? '#/tool/' + id : '#/settings',
    )
    setRoute(route())
  }
  function close() {
    if (history.state?.parent) history.back()
    else {
      history.replaceState({}, '', '#/')
      setRoute(route())
    }
  }
  function toggle(id: string) {
    const saved = favorites.includes(id)
    setFavorites(saved ? favorites.filter((t) => t !== id) : [id, ...favorites])
    toast(saved ? '已取消收藏' : '已添加至我的收藏')
  }
  function remove(key: typeof confirm) {
    if (!key) return
    if (confirm !== key) {
      setConfirm(key)
      return
    }
    if (key === 'favorite') setFavorites([])
    else if (key === 'recent') setRecent([])
    else {
      try {
        localStorage.removeItem('qingyu:markdown-draft')
      } catch {
        toast('无法访问本机存储', 'error')
        return
      }
    }
    setConfirm(undefined)
    toast('已清空')
  }
  const brand = (
    <button className="brand" onClick={() => select('all')}>
      <img src={import.meta.env.BASE_URL + 'logo.svg'} alt="" width="36" height="36" />
      <span>轻屿工具箱</span>
    </button>
  )
  const navButton = ({ id, icon: Icon, label }: (typeof sections)[number]) => {
    const count =
      id === 'favorite'
        ? favorites.length
        : id === 'recent'
          ? recent.length
          : id === 'all'
            ? catalog.length
            : catalog.filter((t) => t.group === id).length
    return (
      <button
        key={id}
        className="nav-btn"
        title={label}
        aria-label={label}
        aria-current={section.id === id ? 'page' : undefined}
        onClick={() => select(id)}
      >
        <Icon size={19} strokeWidth={1.85} />
        <span>{label}</span>
        {id !== 'recent' && count > 0 && <small>{count}</small>}
      </button>
    )
  }
  return (
    <div className={'shell' + (drawer ? ' drawer' : '') + (collapsed ? ' collapsed' : '')}>
      <header className="mobile-top" inert={drawer}>
        <button className="icon-btn" aria-label="打开导航" onClick={() => setDrawer(true)}>
          <Menu size={22} />
        </button>
        {brand}
        <button className="icon-btn" aria-label="切换主题" onClick={toggleTheme}>
          {dark ? <Sun size={21} /> : <Moon size={21} />}
        </button>
      </header>
      {drawer && <button className="scrim" aria-label="收起导航" onClick={() => setDrawer(false)} />}
      <aside aria-label="工具导航">
        <div className="brand-row">
          {brand}
          <button className="icon-btn hide-desktop" aria-label="关闭导航" onClick={() => setDrawer(false)}>
            <X size={19} />
          </button>
        </div>
        <nav>
          {sections.slice(0, 3).map(navButton)}
          <div className="nav-divider" />
          <h2>工具分类</h2>
          {sections.slice(3).map(navButton)}
        </nav>
        <div className="side-bottom">
          <button className="privacy" onClick={() => open()}>
            <span>
              <ShieldCheck size={16} />
              本地处理，隐私安全
            </span>
          </button>
          <div className="nav-divider" />
          <button
            className="nav-btn dark-switch"
            role="switch"
            aria-label="深色模式"
            aria-checked={dark}
            onClick={toggleTheme}
            title={dark ? '切换为浅色模式' : '切换为深色模式'}
          >
            {dark ? <Sun size={19} /> : <Moon size={19} />}
            <span>深色模式</span>
            <i className="switch" />
          </button>
          <div className="preferences">
            <button className="nav-btn" aria-label="偏好设置" onClick={() => open()} title="偏好设置">
              <Settings size={19} />
              <span>偏好设置</span>
            </button>
            <button
              className="icon-btn collapse-btn"
              onClick={() => setCollapsed(!collapsed)}
              title={collapsed ? '展开侧栏' : '收起侧栏'}
              aria-label={collapsed ? '展开侧栏' : '收起侧栏'}
            >
              {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            </button>
          </div>
        </div>
      </aside>
      <main inert={drawer}>
        <div className="wrap">
          <section className="hero">
            <div className="blueprint" />
            <div className="art">
              <img src={import.meta.env.BASE_URL + 'toolbox.webp'} fetchPriority="high" alt="" />
            </div>
            <div className="search-section">
              <h1>今天想用什么工具？</h1>
              <form
                role="search"
                className="searchbox"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (searching && items.length) open(items[0].id)
                }}
              >
                <Search size={21} strokeWidth={2} />
                <input
                  ref={search}
                  aria-label="搜索工具"
                  placeholder="搜索工具名称、拼音或关键词..."
                  maxLength={120}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown' && !e.nativeEvent.isComposing && items.length) {
                      e.preventDefault()
                      document.querySelector<HTMLButtonElement>('.cards .launch')?.focus()
                    }
                  }}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                />
                {query ? (
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="清除搜索"
                    onClick={() => {
                      setQuery('')
                      search.current?.focus()
                    }}
                  >
                    <X size={18} />
                  </button>
                ) : (
                  <button type="button" className="keycap" onClick={() => search.current?.focus()}>
                    {isMac ? '⌘ K' : 'Ctrl K'}
                  </button>
                )}
              </form>
            </div>
          </section>
          <header className="toolbar">
            <h2 aria-live="polite">
              {searching ? '搜索结果' : section.label} <span>{items.length}</span>
            </h2>
            <div className="view-actions">
              {showFavorites ? (
                <button className="sort" onClick={() => open('manage')}>
                  <ListOrdered size={17} />
                  管理收藏
                </button>
              ) : showRecent ? (
                recent.length > 0 && (
                  <button className="sort clear" onClick={() => remove('recent')}>
                    <Trash2 size={16} />
                    {confirm === 'recent' ? '确认清空' : '清空记录'}
                  </button>
                )
              ) : (
                <label className="sort">
                  <ArrowDownWideNarrow size={17} />
                  <span>{sort}</span>
                  <ChevronDown size={14} />
                  <select
                    aria-label="排序方式"
                    value={sort}
                    onChange={(e) => setSort(e.target.value as typeof sort)}
                  >
                    {sortOptions.map((opt) => (
                      <option key={opt}>{opt}</option>
                    ))}
                  </select>
                </label>
              )}
              <div className="views" role="group" aria-label="切换视图">
                <button
                  aria-pressed={view === 'grid'}
                  title="网格视图"
                  aria-label="网格视图"
                  onClick={() => setView('grid')}
                >
                  <LayoutGrid size={17} strokeWidth={2} />
                </button>
                <button
                  aria-pressed={view === 'list'}
                  title="列表视图"
                  aria-label="列表视图"
                  onClick={() => setView('list')}
                >
                  <List size={19} strokeWidth={2} />
                </button>
              </div>
            </div>
          </header>
          {items.length > 0 ? (
            <div className={'cards ' + view} onKeyDown={navigateCards}>
              {items.map((item) => (
                <Launcher
                  key={item.id}
                  tool={item}
                  saved={favorites.includes(item.id)}
                  toggle={() => toggle(item.id)}
                  open={() => open(item.id)}
                />
              ))}
            </div>
          ) : (
            <div className="empty">
              {searching ? (
                <SearchX size={34} />
              ) : section.id === 'favorite' ? (
                <Star size={34} />
              ) : (
                <Clock3 size={34} />
              )}
              <h3>
                {searching
                  ? '没有找到相关工具'
                  : section.id === 'favorite'
                    ? '还没有收藏的工具'
                    : '暂无使用记录'}
              </h3>
              <p>
                {searching
                  ? '试试更短的关键词，比如「图片」或「PDF」'
                  : section.id === 'favorite'
                    ? '点击工具卡片右上角的星标，即可在这里快速找到它。'
                    : remember
                      ? '打开过的工具将按使用时间排列。'
                      : '最近使用记录已停用，可在偏好设置中开启。'}
              </p>
              <button onClick={() => select('all')}>浏览全部工具</button>
            </div>
          )}
        </div>
        {backTop && (
          <button
            className="to-top"
            aria-label="回到顶部"
            title="回到顶部"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            <ArrowUp size={20} />
          </button>
        )}
      </main>
      {tool && (
        <Modal
          key={tool.id}
          close={close}
          heading={
            <>
              <ToolIcon tool={tool} />
              <div className="grow">
                <h2 id="modal-title">{tool.name}</h2>
                <p>{tool.desc}</p>
              </div>
              <button
                className="icon-btn copy-link"
                onClick={() => share(tool.id)}
                aria-label="复制工具链接"
                title="复制工具链接"
              >
                <Link2 size={19} />
              </button>
              <Favorite tool={tool} active={favorites.includes(tool.id)} toggle={() => toggle(tool.id)} />
            </>
          }
        >
          <ToolBoundary>
            <Suspense
              fallback={
                <div className="loading">
                  <LoaderCircle size={23} />
                  加载中…
                </div>
              }
            >
              <tool.View />
            </Suspense>
          </ToolBoundary>
        </Modal>
      )}
      {managing && <FavoriteManager favorites={favorites} save={setFavorites} close={close} />}
      {settings && (
        <Modal
          compact
          close={close}
          heading={
            <>
              <Settings2 size={22} />
              <h2 className="grow" id="modal-title">
                偏好设置
              </h2>
            </>
          }
        >
          <div className="stack prefs">
            <h3>外观</h3>
            <div className="row">
              {themes.map((v, i) => {
                const Icon = [Monitor, Sun, Moon][i]
                return (
                  <button
                    className={'grow ' + (theme === v ? 'chosen' : '')}
                    aria-pressed={theme === v}
                    onClick={() => setTheme(v)}
                    key={v}
                  >
                    <Icon size={17} />
                    {['跟随系统', '浅色', '深色'][i]}
                    {theme === v && <Check size={15} />}
                  </button>
                )
              })}
            </div>
            <div className="row">
              <h3 className="grow">记录最近使用的工具</h3>
              <button
                className="pref-switch"
                role="switch"
                aria-label="记录最近使用的工具"
                aria-checked={remember}
                onClick={() => setRemember(!remember)}
              >
                <i className="switch" />
              </button>
            </div>
            <div className="panel stack">
              <h3 className="row">
                <ShieldCheck size={18} />
                本地处理，隐私安全
              </h3>
              <p className="muted">
                文件、文本和生成的密码都在浏览器内处理，无需上传。偏好、收藏和使用记录保存在当前浏览器。Markdown
                草稿需单独开启保存。
              </p>
              <p className="muted" role="status">
                {
                  {
                    ready: '离线缓存已就绪。断开网络后，也可以在此浏览器中重新打开工具箱。',
                    installing: '正在缓存工具资源，完成后即可离线使用。',
                    unavailable: '当前环境不支持离线缓存，请保持网络连接。',
                    failed: '未能完成离线缓存。请检查可用存储空间，联网后刷新页面。',
                  }[offline]
                }
              </p>
            </div>
            <div className="row">
              {(['recent', 'favorite', 'draft'] as const).map((key, i) => (
                <button
                  className={confirm === key ? 'danger' : ''}
                  key={key}
                  disabled={
                    key === 'favorite' ? !favorites.length : key === 'recent' ? !recent.length : false
                  }
                  onClick={() => remove(key)}
                >
                  {confirm === key ? '确认清空' : '清空'}
                  {['记录', '收藏', '草稿'][i]}
                </button>
              ))}
            </div>
          </div>
        </Modal>
      )}
      {!modal && <Toaster />}
    </div>
  )
}
