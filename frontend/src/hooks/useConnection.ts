import { useEffect, useState } from 'react'
import { api } from '../services/api'
export function useConnection() {
  const [status, set] = useState('Checking…')
  useEffect(() => {
    const check = () =>
      api<{ ready: boolean }>('/ready')
        .then((data) => set(data.ready ? 'Connected' : 'Offline'))
        .catch(() => set('Offline'))
    void check()
    const timer = setInterval(check, 30000)
    return () => clearInterval(timer)
  }, [])
  return status
}
