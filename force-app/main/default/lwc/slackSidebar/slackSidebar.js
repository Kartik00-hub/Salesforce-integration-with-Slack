// SlackSidebar LWC
import { LightningElement, track, api } from 'lwc';
import createConversation from '@salesforce/apex/SlackIntegrationController.createConversation';


export default class SlackSidebar extends LightningElement {
    @track showChannels = false;
    @api compactMode = false;
    @track showAddInput = false;
    newChannelName = '';
    @track creating = false;
    @api channels = ['all-metadologie', 'general', 'metadologie-it-collab', 'social'];
    // simple component: emit channelselect so parent container handles navigation

    toggleChannels() {
        this.showChannels = !this.showChannels;
    }
    
    
    onChannelClick(event) {
        const name = event.currentTarget.dataset.name || event.currentTarget.innerText;
        this.dispatchEvent(new CustomEvent('channelselect', { detail: { name } }));
    }

    onAddClick() {
        this.showAddInput = true;
        setTimeout(() => {
            const input = this.template.querySelector('.new-channel');
            if (input) input.focus();
        }, 0);
    }

    onNewChannelInput(e) {
        this.newChannelName = e.target.value;
    }

    onNewChannelKeyDown(e) {
        // Enter to submit, Escape to cancel
        if (e.key === 'Enter') {
            e.preventDefault();
            this.createChannel();
        } else if (e.key === 'Escape') {
            e.preventDefault();
            this.cancelCreate();
        }
    }

    // Utility to extract a friendly error message from different error shapes
    getErrorMessage(err) {
        try {
            if (!err) return 'Unknown error';
            // If Apex returned AuraHandledException, it often comes as err.body.message
            if (err.body) {
                // body can be an array, object, or string
                if (Array.isArray(err.body)) {
                    return err.body.map(item => item.message || JSON.stringify(item)).join(' - ');
                }
                if (typeof err.body === 'object') {
                    if (err.body.message) return err.body.message;
                    // sometimes the server puts errors under output or other keys
                    if (err.body.output && err.body.output.errors) return JSON.stringify(err.body.output.errors);
                    return JSON.stringify(err.body);
                }
                if (typeof err.body === 'string') return err.body;
            }
            if (err.message) return err.message;
            // fallback to stringifying the whole error
            return JSON.stringify(err);
        } catch (ex) {
            try { return String(err); } catch (e) { return 'Unknown error'; }
        }
    }

    cancelCreate() {
        this.showAddInput = false;
        this.newChannelName = '';
    }

   async createChannel() {
    const name = (this.newChannelName || '').trim();
    if (!name) return;

    try {
        this.creating = true;

        // Call Apex to create the channel in Slack
        const result = await createConversation({ name: name, isPrivate: false });

        if (result && result.channel) {
            const channelObj = result.channel; // { id, name }

            // Add to local channels list
            if (!this.channels.includes(channelObj.name)) {
                this.channels = [...this.channels, channelObj.name];
            }

            // Update channelIds mapping
            this.channelIds = { ...this.channelIds, [channelObj.name]: channelObj.id };

            this.dispatchEvent(new CustomEvent('channelcreated', { detail: { name: channelObj.name, channel: channelObj } }));

            this.showAddInput = false;
            this.newChannelName = '';
            this.creating = false;

            // Automatically select the newly created channel
            this.dispatchEvent(new CustomEvent('channelselect', { detail: { name: channelObj.name } }));

            this.dispatchEvent(new ShowToastEvent({ title: 'Success', message: 'Channel created in Slack: ' + channelObj.name, variant: 'success' }));
        } else {
            throw new Error('Slack did not return channel info');
        }

    } catch (err) {
        this.creating = false;
        const msg = (err && err.body && err.body.message) ? err.body.message : this.getErrorMessage(err);
        this.dispatchEvent(new CustomEvent('showtoast', { detail: { title: 'Create channel failed', message: msg, variant: 'error' } }));
        console.error('Slack create channel error', err);
    }
}
}
