import { LightningElement, track } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import getSlackMessages from '@salesforce/apex/SlackIntegrationController.getSlackMessages';
import sendSlackMessage from '@salesforce/apex/SlackIntegrationController.sendSlackMessage';
import uploadFileToSlack from '@salesforce/apex/SlackIntegrationController.uploadFileToSlack';
import sendSlackMessageWithAttachments from '@salesforce/apex/SlackIntegrationController.sendSlackMessageWithAttachments';
import EditMessage from '@salesforce/apex/SlackIntegrationController.EditMessage';
import DeleteMessage from '@salesforce/apex/SlackIntegrationController.DeleteMessage';
import listConversations from '@salesforce/apex/SlackIntegrationController.listConversations';

export default class SlackApp extends LightningElement {
    @track channels = [];

    channelIds = {
        // 'all-metadologie': 'C09EZJ318QP',
        // 'general': 'C09GET2R5AL',
        // 'metadologie-it-collab': 'C09FS9470N8',
        // 'social': 'C09EZJ32MJT'
    };

    @track showChannels = true;
    @track activeChannel = null;
    @track messages = [];
    @track newMessage = '';
    @track loadingMore = false;
    @track pendingAttachments = [];
    @track editingMessageId = null;
    @track editingText = '';

    selectedFile;
    nextCursor = null;
    hasMore = false;
    pageLimit = 5;


    toggleChannels() {
        this.showChannels = !this.showChannels;
    }
     
     connectedCallback() {
    this.loadChannels();
     }

    async loadChannels() {
         try {
    const chanList = await listConversations();
           this.channelIds = {};
          this.channels = [];
          chanList.forEach(ch => {
              this.channelIds[ch.name] = ch.id;
               this.channels.push(ch.name);
           });
           if (this.channels.length > 0) {
              this.activeChannel = this.channels[0];
              this.loadMessages();
           }
       } catch (err) {
          console.error('Error loading channels', err);
       }
    }

    handleChannelClick(event) {
        // event may be a CustomEvent from sidebar or a DOM event; normalize
        const label = (event && event.detail && event.detail.name) ? event.detail.name : (event.target ? (event.target.dataset.name || event.target.innerText) : null);
        if (!label) return;
        const channelName = label.replace('#', '').trim();
        this.activeChannel = channelName;
        // reset message state so renderedCallback/loadMessages fetch fresh history
        this.messages = [];
        this.nextCursor = null;
        this.hasMore = false;
        this._loadedFor = null;
        const channelId = this.channelIds ? this.channelIds[this.activeChannel] : null;
        if (channelId) {
            this.loadMessages(channelId, null);
            // ensure scroll listener is setup after first render
            setTimeout(() => this.setupScrollListener(), 0);
        }
    }

    handleShowToast(event) {
        const d = event.detail || {};
        const title = d.title || 'Info';
        const message = d.message || '';
        const variant = d.variant || 'info';
        this.dispatchEvent(new ShowToastEvent({ title, message, variant }));
    }

    handleChannelCreated(event) {
        const d = event.detail || {};
        const name = d.name;
        const channelObj = d.channel;
        if (!name) return;
        // append to channels list if missing
        if (!this.channels.includes(name)) {
            this.channels = [...this.channels, name];
        }
        // if the server returned an id, add to channelIds mapping
        if (channelObj && channelObj.containsKey && typeof channelObj.containsKey === 'function') {
            // channelObj is a map (from Apex) - but in JS it will be a plain object.
        }
        try {
            const id = channelObj && channelObj.id ? channelObj.id : null;
            if (id) {
                // update mapping
               this.channelIds = { ...this.channelIds, [name]: id };
          if (!this.channels.includes(name)) {
              this.channels = [...this.channels, name];
           }
            }
            this.dispatchEvent(new ShowToastEvent({ title: 'Created', message: 'Channel created: ' + name, variant: 'success' }));
        } catch (err) {
            // ignore
        }
    }

    async loadMessages(channelId, cursor) {
        try {
           
            if (cursor) this.loadingMore = true;

           
            this.loadingMore = true;

            const result = await getSlackMessages({
                channel: channelId,
                msgLimit: this.pageLimit,
                cursor: cursor
            });

            const rawMessages = result.messages || [];

            const mapped = rawMessages.map(m => {
                let attachments = [];

                if (m.files && Array.isArray(m.files)) {
                    attachments = m.files.map(f => {
                        return {
                            id: f.id,
                            name: f.name,
                            url: f.url_private,
                            mimetype: f.mimetype
                        };
                    });
                }

                return {
                    id: m.ts,
                    ts: m.ts,
                    author: m.user || m.username || (m.user_profile && m.user_profile.real_name) || 'unknown',
                    text: m.text || '',
                    time: this.formatSlackTs(m.ts),
                    files: attachments,
                    raw: m
                };
            });

            // The backend returns messages in reverse order. Reverse them so
            // older messages are first and newer messages end up at the bottom
            // when merged into the existing list.
            const ordered = Array.isArray(mapped) ? mapped.reverse() : mapped;

            if (cursor) {
                
                const container = this.template.querySelector('.messages');
                const prevScrollHeight = container ? container.scrollHeight : null;

                this.messages = [...ordered, ...this.messages];

              
                setTimeout(() => {
                    if (container && prevScrollHeight != null) {
                        const added = container.scrollHeight - prevScrollHeight;
                        container.scrollTop = added;
                    }
                    this.loadingMore = false;
                }, 0);
            } else {
            
                this.messages = [...ordered, ...this.messages];
                this.loadingMore = false;
            }

           
            this.nextCursor = (result.response_metadata && result.response_metadata.next_cursor) ? result.response_metadata.next_cursor : result.next_cursor;
            this.hasMore = !!this.nextCursor;

            
            this.loadingMore = false;

           
            if (cursor) {
                // keep viewport stable: after prepending, set scrollTop so the
                // first previously-visible message stays in view. We'll wait
                // a tick to allow the DOM to render.
                requestAnimationFrame(() => {
                    const container = this.template.querySelector('.messages');
                    if (container) {
                        
                        container.scrollTop = container.scrollHeight - this._previousScrollHeight;
                    }
                });
            } else {
           
                this.scrollToBottom();
            }

            // After messages are merged, ensure the container scrolls to the
            // bottom so the newest messages are visible (for initial load).
            if (!cursor) this.scrollToBottom();
        } catch (err) {
            console.error('Error loading messages', err);
            this.loadingMore = false;
        }
    }



    async loadMoreHandler() {
        if (!this.nextCursor) return;
        const channelId = this.channelIds[this.activeChannel];
        // capture previous scroll height so we can keep viewport stable after prepending
        const container = this.template.querySelector('.messages');
        this._previousScrollHeight = container ? container.scrollHeight : null;
        await this.loadMessages(channelId, this.nextCursor);
    }

    setupScrollListener() {
       
        const container = this.template.querySelector('.messages');
        if (!container) return;

       
        if (this._boundScrollHandler) {
            container.removeEventListener('scroll', this._boundScrollHandler);
        }

        this._boundScrollHandler = (ev) => {
            const el = ev.target;
           
            if (el.scrollTop <= 10 && this.hasMore && !this.loadingMore) {
                // store previous scroll height so loadMessages can restore viewport
                this._previousScrollHeight = el.scrollHeight;
                this.loadMessages(this.channelIds[this.activeChannel], this.nextCursor);
            }
        };

        container.addEventListener('scroll', this._boundScrollHandler);
    }

    handleInput(event) {
       
        if (this.editingMessageId) {
            this.editingText = event.target.value;
        } else {
            this.newMessage = event.target.value;
        }
    }

    async sendMessage() {
        if (!this.newMessage || !this.activeChannel) return;
        const channelId = this.channelIds[this.activeChannel];
        try {
            if (this.pendingAttachments && this.pendingAttachments.length) {
                const attachments = this.pendingAttachments.map(a => ({ pretext: 'File: ' + a.name, text: a.url || a.name }));
                await sendSlackMessageWithAttachments({ text: this.newMessage, channel: channelId, attachmentsJson: JSON.stringify(attachments) });

                this.messages = [
                    ...this.messages,
                    { ts: String(Date.now()), user: 'You', text: this.newMessage, time: 'Now', files: this.pendingAttachments }
                ];

               
                this.pendingAttachments = [];
            } else {
                await sendSlackMessage({ text: this.newMessage, channel: channelId });

                this.messages = [
                    ...this.messages,
                    { ts: String(Date.now()), user: 'You', text: this.newMessage, time: 'Now' }
                ];
            }

            alert('Message sent to Slack!');
            this.newMessage = '';
           
            this.clearComposer();
            
            this.scrollToBottom();



        } catch (err) {
            console.error('Send failed', err);

        }
    }


    formatSlackTs(ts) {
        if (!ts) return '';
        const ms = Math.floor(parseFloat(ts) * 1000);
        const d = new Date(ms);
        return d.toLocaleString();
    }


    handleKeyPress(evt) {
        if (evt.key === 'Enter' && !evt.shiftKey) {
            evt.preventDefault();
          
            if (this.editingMessageId) {
                this.saveEdit();
            } else {
                this.sendMessage();
            }
        }
    }
    handleFileChange(event) {
        this.selectedFile = event.target.files[0];
       
        if (this.selectedFile) {
     
            this.handleUpload();
        }
    }

    triggerFilePicker() {
        const input = this.template.querySelector('.hidden-file-input');
        if (input) input.click();
    }

    removePendingAttachment(event) {
        const id = event.target.dataset.id;
        if (!id) return;
        this.pendingAttachments = this.pendingAttachments.filter(a => a.id !== id);
    }

    startEdit(event) {
        const ts = event.currentTarget.dataset.ts;
        if (!ts) return;
       
        this.editingMessageId = ts;
        const msg = this.messages.find(m => (m.ts || m.id) === ts);
        this.editingText = msg ? (msg.text || '') : '';
        if (msg) msg._editing = true;
       
        this.newMessage = '';
        setTimeout(() => {
            const ta = this.template.querySelector('.chat-input textarea');
            if (ta) ta.focus();
            // ensure the DOM value matches the editingText we just set
            this.updateComposerDom();
        }, 0);
    }

    onEditInput(event) {
        this.editingText = event.target.value;
    }

    async saveEdit() {
        const ts = this.editingMessageId;
        if (!ts) return;
        const channelId = this.channelIds[this.activeChannel];
        try {
            await EditMessage({ channel: channelId, ts: ts, newText: this.editingText });
           
            this.messages = this.messages.map(m => {
                if ((m.ts || m.id) === ts) {
                    return { ...m, text: this.editingText, _editing: false };
                }
                return m;
            });
            this.editingMessageId = null;
            this.editingText = '';
         
            this.clearComposer();
            this.showToast('Updated', 'Message updated on Slack', 'success');
        } catch (err) {
            console.error('Edit failed', err);
            const msg = (err && err.body && err.body.message) ? err.body.message : 'Failed to update message';
            this.showToast('Error', msg, 'error');
        }
    }

    cancelEdit() {
        const ts = this.editingMessageId;
        if (!ts) return;
        this.messages = this.messages.map(m => ((m.ts || m.id) === ts) ? { ...m, _editing: false } : m);
        this.editingMessageId = null;
        this.editingText = '';
    
        this.clearComposer();
    }

    async handleUpload() {
        if (!this.selectedFile || !this.activeChannel) return;
        try {
            const channelId = this.channelIds[this.activeChannel];
            if (!channelId) {
                console.error('Missing channel ID mapping for', this.activeChannel);
                return;
            }
            // Basic size guard: uploading very large files via Apex parameters
            // may hit heap/transport limits. Warn user for files > 8MB.
            const maxWarn = 8 * 1024 * 1024; // 8MB
            if (this.selectedFile.size > maxWarn) {
                if (!confirm('This file is larger than 8MB and may fail to upload via Apex. Continue?')) {
                    return;
                }
            }
            const meta = await uploadFileToSlack({
                fileName: this.selectedFile.name,
                base64Data: await this.readFileAsBase64(this.selectedFile),
                channel: channelId
            });

            if (meta) {
                
                this.pendingAttachments = [...this.pendingAttachments, { id: meta.id, name: meta.name || this.selectedFile.name, url: meta.url }];
            }

            alert('File uploaded successfully! Added to pending attachments.');
        } catch (err) {
            console.error('Upload failed', err);
        }
    }


    readFileAsBase64(file) {
        // Read file as ArrayBuffer and convert to base64. This avoids the
        // data: URL prefix and is slightly more efficient for large files.
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = (err) => reject(err);
            reader.onload = () => {
                try {
                    const arrayBuffer = reader.result;
                    const bytes = new Uint8Array(arrayBuffer);
                    let binary = '';
                    const chunkSize = 0x8000; // process in chunks to avoid stack issues
                    for (let i = 0; i < bytes.length; i += chunkSize) {
                        const chunk = bytes.subarray(i, i + chunkSize);
                        binary += String.fromCharCode.apply(null, chunk);
                    }
                    const base64 = btoa(binary);
                    resolve(base64);
                } catch (err) {
                    reject(err);
                }
            };
            reader.readAsArrayBuffer(file);
        });
    }

   
    scrollToBottom() {
        const run = () => {
            const container = this.template.querySelector('.messages');
            if (container) {
                container.scrollTop = container.scrollHeight;
            }
        };

        if (window && typeof window.requestAnimationFrame === 'function') {
            window.requestAnimationFrame(() => {
                // give a tick for LWC to render
                setTimeout(run, 0);
            });
        } else {
            // fallback
            setTimeout(run, 0);
        }
    }

    // Keep the composer textarea DOM in sync with component state. When
    // editingMessageId is set, the textarea should show editingText; otherwise
    // it shows newMessage. This is necessary because LWC templates don't
    // automatically bind textarea value to tracked fields.
    updateComposerDom() {
        const ta = this.template.querySelector('.chat-input textarea');
        if (!ta) return;
        if (this.editingMessageId) {
            ta.value = this.editingText || '';
        } else {
            ta.value = this.newMessage || '';
        }
    }

    // Clear the composer after sending a message (not when entering edit).
    clearComposer() {
        this.newMessage = '';
        this.editingText = '';
        const ta = this.template.querySelector('.chat-input textarea');
        if (ta) ta.value = '';
    }
   async handleDelete(event) {
    // read ts from the clicked button (use currentTarget)
    const ts = event.currentTarget.dataset.ts;
    if (!ts) return;

  
    const channelId = this.channelIds[this.activeChannel];
    if (!channelId) {
      this.showToast('Error', 'Channel not selected or mapping missing.', 'error');
      return;
    }

  
    if (!confirm('Are you sure you want to delete this message?')) return;

    try {
      await DeleteMessage({ channel: channelId, ts: ts });

      // remove message locally
      this.messages = this.messages.filter(m => (m.ts || m.id) !== ts);

      this.showToast('Deleted', 'Message deleted from Slack', 'success');

    } catch (err) {
      console.error('Delete failed', err);
      // show error toast (err.body?.message may exist)
      const msg = (err && err.body && err.body.message) ? err.body.message : 'Failed to delete message';
      this.showToast('Error', msg, 'error');
    }
  }

  showToast(title, message, variant='info') {
    this.dispatchEvent(new ShowToastEvent({ title, message, variant }));
  }

    

}
