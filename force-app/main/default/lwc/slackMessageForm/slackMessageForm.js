// slackMessageForm.js
// slackMessageForm.js
import { LightningElement, track } from 'lwc';
import sendSlackMessage from '@salesforce/apex/SlackIntegrationController.sendSlackMessage';

export default class SlackMessageForm extends LightningElement {
    @track messageText = '';
    @track channel = '';

    handleMessageChange(event) {
        this.messageText = event.target.value;
    }

    handleChannelChange(event) {
        this.channel = event.target.value;
    }

    handleSend() {
        console.log('Sending message:', this.messageText, this.channel);
        
        sendSlackMessage({ text: this.messageText, channel: this.channel })
            .then(() => {
                alert('Message sent to Slack!');
                this.messageText = '';
            })
            .catch(error => {
                console.error(error);
                alert('Failed to send message.');
            });
    }
}

