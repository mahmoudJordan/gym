import { NavLink } from 'react-router-dom'
import { IconProgress, IconSettings, IconToday } from './Icons'
import { vibrate } from '../lib/device'

const tabs = [
  { to: '/', label: 'Today', Icon: IconToday },
  { to: '/progress', label: 'Progress', Icon: IconProgress },
  { to: '/settings', label: 'Settings', Icon: IconSettings },
]

export function TabBar() {
  return (
    <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-30 safe-bottom bg-bg/95 backdrop-blur border-t border-card-2" aria-label="Main">
      <div className="grid grid-cols-3 h-[72px]">
        {tabs.map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            onClick={() => vibrate(6)}
            className={({ isActive }) =>
              `tap flex flex-col items-center justify-center gap-1 text-xs font-semibold transition-colors ${isActive ? 'text-volt' : 'text-muted'}`
            }
          >
            <Icon size={26} />
            {label}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
