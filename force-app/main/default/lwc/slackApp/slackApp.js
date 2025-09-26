import { LightningElement, track } from 'lwc';
import getSlackMessages from '@salesforce/apex/SlackIntegrationController.getSlackMessages';
import sendSlackMessage from '@salesforce/apex/SlackIntegrationController.sendSlackMessage';
import uploadFileToSlack from '@salesforce/apex/SlackIntegrationController.uploadFileToSlack';
export default class SlackApp extends LightningElement {
    @track channels = ['all-metadologie','general','metadologie-it-collab','social'];
    
    channelIds = {
        'all-metadologie': 'C09EZJ318QP',
        'general': 'C09GET2R5AL',
        'metadologie-it-collab': 'C09FS9470N8',
        'social': 'C09EZJ32MJT'
    };

    @track showChannels = true;
    @track activeChannel = null;
    @track messages = [];
    @track newMessage = '';
    selectedFile;
    // pagination
    nextCursor = null;
    hasMore = false;
    pageLimit = 5; 

    toggleChannels() {
        this.showChannels = !this.showChannels;
    }

    async handleChannelClick(event) {
        const label = event.target.dataset.name || event.target.innerText;
        const channelName = label.replace('#','').trim();
        this.activeChannel = channelName;
        this.messages = [];
        this.nextCursor = null;
        this.hasMore = false;

        const channelId = this.channelIds[channelName];
        if (!channelId) {
            console.error('Missing channel ID mapping for', channelName);
            return;
        }

        await this.loadMessages(channelId, null);
    }

   async loadMessages(channelId, cursor) {
    try {
        const result = await getSlackMessages({
            channel: channelId,
            limit: this.pageLimit,
            cursor: cursor
        });

        const rawMessages = result.messages || [];

        const mapped = rawMessages.map(m => {
            return {
                id: m.ts,
                ts: m.ts,
                author: m.user || m.username || (m.user_profile && m.user_profile.real_name) || 'unknown',
                text: m.text || '',
                time: this.formatSlackTs(m.ts),
                raw: m
            };
        });

        // Prepend older messages so new ones stay at bottom
        this.messages = [...mapped, ...this.messages];

        // ✅ Correct pagination handling
        this.nextCursor = result.response_metadata?.next_cursor || null;
        this.hasMore = !!this.nextCursor;

    } catch (err) {
        console.error('Error loading messages', err);
    }
}


   
 async loadMoreHandler() {
    if (!this.nextCursor) return;
    const channelId = this.channelIds[this.activeChannel];
    await this.loadMessages(channelId, this.nextCursor);
}

    handleInput(event) {
        this.newMessage = event.target.value;
    }

    async sendMessage() {
        if (!this.newMessage || !this.activeChannel) return;
        const channelId = this.channelIds[this.activeChannel];
        try {
            await sendSlackMessage({ text: this.newMessage, channel: channelId });
            
            this.messages = [
                ...this.messages,
                { ts: String(Date.now()), user: 'You', text: this.newMessage, time: 'Now' }
            ];
             alert('Message sent to Slack!');
            this.newMessage ='';
            // scrollToBottom(this.template.querySelector('.messages'));
              // scroll to bottom after render
        setTimeout(() => {
            const container = this.template.querySelector('.messages');
            if (container) container.scrollTop = container.scrollHeight;
        }, 0);


           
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
            this.sendMessage();
        }
    }
     handleFileChange(event) {
        this.selectedFile = event.target.files[0];
    }

    async handleUpload() {
        if (!this.selectedFile || !this.activeChannel) return;
        try {
            const channelId = this.channelIds[this.activeChannel]; 
                  if (!channelId) {
            console.error('Missing channel ID mapping for', this.activeChannel);
            return;
        }
            await uploadFileToSlack({
                fileName: this.selectedFile.name,
                base64Data: await this.readFileAsBase64(this.selectedFile),
                channel: channelId 
            });
            alert('File uploaded successfully!');
        } catch (err) {
            console.error('Upload failed', err);
        }
    }

    
    readFileAsBase64(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
                let base64 = reader.result.split(',')[1];
                resolve(base64);
            };
            reader.onerror = error => reject(error);
            reader.readAsDataURL(file);
        });
    }
}
