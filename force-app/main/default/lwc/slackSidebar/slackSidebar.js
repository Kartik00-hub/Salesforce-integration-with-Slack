import { LightningElement, track } from 'lwc';

export default class SlackSidebar extends LightningElement {
    @track showChannels = false;

    toggleChannels() {
        this.showChannels = !this.showChannels;
    }
}
