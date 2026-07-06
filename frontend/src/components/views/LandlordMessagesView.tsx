import React, { useState, useEffect, useRef } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { Search, Send, User, MessageCircle, AlertTriangle, RefreshCw, AlertCircle } from 'lucide-react'

export const LandlordMessagesView: React.FC = () => {
  const [tenants, setTenants] = useState<any[]>([])
  const [selectedTenantId, setSelectedTenantId] = useState<string | null>(null)
  const [messages, setMessages] = useState<any[]>([])
  const [newMessage, setNewMessage] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [loading, setLoading] = useState(true)
  const chatEndRef = useRef<HTMLDivElement>(null)

  // Load all tenants on mount to populate left sidebar
  useEffect(() => {
    async function loadTenants() {
      try {
        setLoading(true)
        // Load tenants
        const { data: tenantsList } = await supabase.from('tenants').select('*')
        
        // Fetch last message for each tenant to display previews and sort
        // Fetch all messages in a single query to extract previews in memory
        const { data: allMsgs } = await supabase.from('messages').select('*').order('created_at', { ascending: false })
        
        if (tenantsList) {
          const lastMsgMap: { [key: string]: any } = {}
          if (allMsgs) {
            allMsgs.forEach((msg: any) => {
              if (!lastMsgMap[msg.tenant_id]) {
                lastMsgMap[msg.tenant_id] = msg
              }
            })
          }

          const formatted = tenantsList.map((t: any) => {
            const lastMsg = lastMsgMap[t.id]
            return {
              ...t,
              lastMessage: lastMsg ? lastMsg.content : null,
              lastMessageTime: lastMsg ? lastMsg.created_at : null
            }
          })
          
          // Sort tenants by last message time descending
          formatted.sort((a: any, b: any) => {
            if (!a.lastMessageTime) return 1
            if (!b.lastMessageTime) return -1
            return new Date(b.lastMessageTime).getTime() - new Date(a.lastMessageTime).getTime()
          })
          
          setTenants(formatted)
          if (formatted.length > 0 && !selectedTenantId) {
            setSelectedTenantId(formatted[0].id)
          }
        }
      } catch (err) {
        console.error('Error loading chat list:', err)
      } finally {
        setLoading(false)
      }
    }
    loadTenants()
  }, [])

  // Load selected tenant's messages and set up polling
  useEffect(() => {
    if (!selectedTenantId) return

    async function loadChatMessages() {
      try {
        const { data } = await supabase
          .from('messages')
          .select('*')
          .eq('tenant_id', selectedTenantId)
          .order('created_at', { ascending: true })
        if (data) {
          setMessages(data)
        }
      } catch (err) {
        console.error('Error loading chat history:', err)
      }
    }

    loadChatMessages()
    const interval = setInterval(loadChatMessages, 4000)
    return () => clearInterval(interval)
  }, [selectedTenantId])

  // Scroll chat window to bottom
  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages])

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newMessage.trim() || !selectedTenantId) return

    try {
      const payload = {
        tenant_id: selectedTenantId,
        sender: 'landlord',
        content: newMessage
      }
      const { data, error } = await supabase.from('messages').insert(payload).select().single()
      if (error) throw error
      if (data) {
        setMessages(prev => [...prev, data])
        
        // Update tenant last message in list
        setTenants(prev => 
          prev.map(t => 
            t.id === selectedTenantId 
              ? { ...t, lastMessage: data.content, lastMessageTime: data.created_at } 
              : t
          )
        )
      }
      setNewMessage('')
    } catch (err) {
      console.error('Error sending response:', err)
    }
  }

  const selectedTenant = tenants.find(t => t.id === selectedTenantId)

  // Filter tenants by search text
  const filteredTenants = tenants.filter(t => 
    t.full_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (t.id_card && t.id_card.includes(searchTerm))
  )

  return (
    <div className="bg-white rounded-3xl border border-slate-150 p-0 shadow-sm flex flex-col lg:flex-row h-[78vh] overflow-hidden">
      {/* Left pane: Tenant chat threads */}
      <div className="w-full lg:w-80 border-r border-slate-150 flex flex-col shrink-0 bg-slate-50/50">
        <div className="p-4 border-b border-slate-150 space-y-3 bg-white">
          <h2 className="text-base font-extrabold text-[#1D3557] flex items-center gap-2">
            <MessageCircle className="h-5 w-5 text-[#4EA8DE]" />
            Tin nhắn của Khách thuê
          </h2>
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm theo tên hoặc số CCCD..."
              className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 p-2 space-y-1">
          {loading ? (
            <div className="text-center py-10 text-slate-400 text-xs flex items-center justify-center gap-1.5 animate-pulse">
              <RefreshCw className="h-4 w-4 animate-spin" />
              Đang tải danh sách...
            </div>
          ) : filteredTenants.length === 0 ? (
            <div className="text-center py-10 text-slate-400 text-xs italic">
              Không tìm thấy khách thuê.
            </div>
          ) : (
            filteredTenants.map(t => {
              const isSelected = t.id === selectedTenantId
              const hasRequest = t.lastMessage && t.lastMessage.startsWith('[Yêu cầu sửa thông tin]:')
              return (
                <button
                  key={t.id}
                  onClick={() => setSelectedTenantId(t.id)}
                  className={`w-full flex items-start gap-3 p-3.5 rounded-xl transition-all text-left border ${
                    isSelected
                      ? 'bg-[#1D3557] border-[#1D3557] text-white'
                      : 'bg-white border-slate-150 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="h-9 w-9 rounded-lg overflow-hidden bg-slate-100 border border-slate-200/50 flex items-center justify-center shrink-0">
                    {t.avatar_url ? (
                      <img src={t.avatar_url} alt={t.full_name} className="w-full h-full object-cover" />
                    ) : (
                      <User className={`h-5 w-5 ${isSelected ? 'text-white' : 'text-slate-400'}`} />
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-0.5">
                    <div className="flex justify-between items-baseline">
                      <h4 className="text-xs font-bold truncate pr-2">{t.full_name}</h4>
                      {t.lastMessageTime && (
                        <span className={`text-[9px] font-medium shrink-0 ${isSelected ? 'text-white/60' : 'text-slate-400'}`}>
                          {new Date(t.lastMessageTime).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      )}
                    </div>
                    {t.lastMessage ? (
                      <p className={`text-[10px] truncate leading-normal flex items-center gap-1 ${
                        isSelected 
                          ? 'text-white/80' 
                          : hasRequest 
                            ? 'text-rose-700 font-bold' 
                            : 'text-slate-500'
                      }`}>
                        {hasRequest && <AlertTriangle className="h-3 w-3 text-rose-600 shrink-0" />}
                        {t.lastMessage}
                      </p>
                    ) : (
                      <p className={`text-[10px] italic ${isSelected ? 'text-white/40' : 'text-slate-400'}`}>
                        Chưa có tin nhắn
                      </p>
                    )}
                  </div>
                </button>
              )
            })
          )}
        </div>
      </div>

      {/* Right pane: Chat box */}
      <div className="flex-1 flex flex-col h-full bg-slate-50/10 overflow-hidden">
        {selectedTenant ? (
          <>
            {/* Header info */}
            <div className="px-5 py-3.5 border-b border-slate-150 bg-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-slate-100 flex items-center justify-center border border-slate-200">
                  {selectedTenant.avatar_url ? (
                    <img src={selectedTenant.avatar_url} alt={selectedTenant.full_name} className="w-full h-full object-cover rounded-lg" />
                  ) : (
                    <User className="h-5 w-5 text-slate-400" />
                  )}
                </div>
                <div>
                  <h3 className="text-xs font-extrabold text-[#1D3557]">{selectedTenant.full_name}</h3>
                  <p className="text-[10px] text-slate-500 font-semibold">SĐT: {selectedTenant.phone || 'Chưa cung cấp'} | CCCD: {selectedTenant.id_card}</p>
                </div>
              </div>
            </div>

            {/* Chat History Panel */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-slate-50/20">
              {messages.length === 0 ? (
                <div className="text-center py-20 text-slate-400 text-xs italic">
                  Chưa có tin nhắn nào trong hộp thoại này.
                </div>
              ) : (
                messages.map(msg => {
                  const isLandlord = msg.sender === 'landlord'
                  const isRequest = msg.content.startsWith('[Yêu cầu sửa thông tin]:')
                  return (
                    <div key={msg.id} className={`flex ${isLandlord ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[75%] rounded-2xl p-3.5 text-xs shadow-sm leading-relaxed ${
                        isLandlord
                          ? 'bg-[#1D3557] text-white rounded-tr-none'
                          : isRequest
                            ? 'bg-rose-50 text-rose-800 border border-rose-100 rounded-tl-none font-bold'
                            : 'bg-white text-slate-800 border border-slate-150 rounded-tl-none'
                      }`}>
                        {isRequest && (
                          <span className="flex items-center gap-1 text-rose-800 text-[10px] font-bold uppercase tracking-wider mb-1">
                            <AlertCircle className="h-3.5 w-3.5 text-rose-600" />
                            Yêu Cầu Thay Đổi Hồ Sơ
                          </span>
                        )}
                        <p className="font-semibold whitespace-pre-wrap">{msg.content}</p>
                        <span className={`block text-[9px] mt-1.5 text-right font-medium ${isLandlord ? 'text-white/60' : 'text-slate-400'}`}>
                          {new Date(msg.created_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    </div>
                  )
                })
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Send Box */}
            <form onSubmit={handleSendMessage} className="p-4 border-t border-slate-150 flex items-center gap-3 bg-white shrink-0">
              <input
                type="text"
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                placeholder="Nhập câu trả lời phản hồi cho khách thuê..."
                className="flex-1 px-4 py-3 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#4EA8DE] bg-slate-50/30 text-slate-800"
              />
              <button
                type="submit"
                className="h-10 w-10 bg-[#1D3557] hover:bg-[#1D3557]/90 text-white rounded-xl flex items-center justify-center transition-all shadow-md shrink-0"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-slate-400 text-xs italic">
            Vui lòng chọn một khách thuê để xem nội dung tin nhắn.
          </div>
        )}
      </div>
    </div>
  )
}
