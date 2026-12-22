import { Component, input } from '@angular/core';

@Component({
  selector: 'app-icon',
  templateUrl: './icon.html',
  styles:
    ':host{display:inline-flex;flex:none;width:1.35rem;height:1.35rem} svg{width:100%;height:100%}',
})
export class Icon {
  name = input.required<string>();
}
