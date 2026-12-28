import {useState,useEffect} from 'react'
import {Link,useParams,useNavigate} from 'react-router-dom'
import {CheckCircle2,Circle} from 'lucide-react'
import {api,mutate,stream} from '../services/api'
import {Loading,useLoad,useAction,Notice} from '../components/Common'
import type {Order} from '../types'
import {price} from '../utils/format'
const stages=['PLACED','ACCEPTED','PREPARING','OUT_FOR_DELIVERY','DELIVERED']
const label=(s:string)=>s.replaceAll('_',' ').toLowerCase()
export const when=(s:string)=>new Date(s).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'})+' IST'
function useLive(id:string){
 const [state,set]=useState<Order>(),[error,fail]=useState(''),[retry,bump]=useState(0)
 useEffect(()=>{
 const abort=new AbortController()
 const seen=new Set<number>()
 let timer:number,backoff=1200
 async function listen(){
 try{
 const order=await api<Order>('/api/orders/'+id,undefined,'GET',abort.signal)
 if(abort.signal.aborted)return
 set(order);fail('')
 order.events.forEach(e=>seen.add(e.id))
 if(['DELIVERED','CANCELLED'].includes(order.status))return
 await stream('/api/orders/'+id+'/events',undefined,(event,data)=>{
 if(event==='order.status.changed'&&data.id&&!seen.has(data.id)){
 seen.add(data.id)
 set(o=>o&&({...o,status:data.status!,events:[...o.events,data as Order['events'][number]]}))
 backoff=1200
 }
 },abort.signal)
 }catch{if(!abort.signal.aborted)fail('Updates interrupted. Reconnecting…')}
 if(!abort.signal.aborted){timer=window.setTimeout(listen,backoff);backoff=Math.min(backoff*2,15000)}
 }
 void listen()
 return()=>{abort.abort();clearTimeout(timer)}
 },[id,retry])
 return {order:state?.order_id===id?state:undefined,error,refresh:()=>bump(x=>x+1)}
}
export function Tracking({id,compact=false}:{id:string;compact?:boolean}){
 const {order:o,error,refresh}=useLive(id)
 const action=useAction(),nav=useNavigate()
 if(!o)return <Loading error={error}/>
 return <div className="panel stack">
 <div className="between flex-wrap"><h3>{o.restaurant_name}</h3><span className="tag capitalize">{label(o.status)}</span></div>
 <small><span className="block">{id}</span><time dateTime={o.created_at}>{when(o.created_at)}</time></small>
 <Notice error={error||action.error}/>
 {compact?<Link to={'/orders/'+id}>Track order →</Link>:<>
 {o.items.map(i=><div key={i.dish_id} className="between"><span>{i.quantity} × {i.name}</span>{price(i.price*i.quantity)}</div>)}
 <strong>Total {price(o.total)} · ETA {o.eta_minutes} min from placement</strong>
 <ol className="stack bill">{(o.status==='CANCELLED'?o.events.map(e=>e.status):stages).map(s=>{
 const e=o.events.find(e=>e.status===s)
 return <li className={'between '+(!e?'muted':'')} key={s}><span className="row capitalize">{e?<CheckCircle2/>:<Circle/>}{label(s)}</span>{e&&<small>{when(e.at)}</small>}</li>
 })}</ol>
 {stages.slice(0,3).includes(o.status)&&<button className="secondary" disabled={action.busy} onClick={()=>action.run(async()=>{await api('/api/orders/'+id+'/cancel',{});refresh()})}>Cancel order</button>}
 <button className="primary" disabled={action.busy} onClick={()=>action.run(async()=>{await mutate('/api/orders/'+id+'/reorder',{});nav('/cart')})}>Reorder to cart</button>
 </>}
 </div>
}
export function Track(){const {id,placed}=useParams()
 return <main className="page narrow"><h1>{placed?'Order confirmed':'Live tracking'}</h1><Tracking id={id!}/><Link to="/orders">Order history</Link></main>}
export function Orders(){
 const {data,error}=useLoad<{orders:Order[]}>('/api/orders',10000)
 return <main className="page narrow"><h1>Order history</h1>
 {!data?<Loading error={error}/>:data.orders.length?data.orders.map(o=><Link key={o.order_id} to={'/orders/'+o.order_id} className="panel stack"><div className="between"><h3>{o.restaurant_name}</h3><strong>{price(o.total)}</strong></div>
 <p>{o.items.map(i=>i.quantity+' × '+i.name).join(', ')}</p><div className="between"><small>{when(o.created_at)}</small><span className="tag capitalize">{label(o.status)}</span></div></Link>):<p>No simulated orders yet. <Link to="/discover">Find a meal</Link></p>}
 </main>
}
