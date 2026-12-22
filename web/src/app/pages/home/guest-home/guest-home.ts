import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../shared/components/icon/icon';

@Component({
  selector: 'app-guest-home',
  imports: [RouterLink, Icon],
  templateUrl: './guest-home.html',
  styleUrl: './guest-home.css',
})
export class GuestHome {}
