// Session tracking utility for PostHog analytics

interface SessionData {
  session_id: string;
  start_time: number;
  swipes_total: number;
  right_swipes: number;
  left_swipes: number;
  delivery_clicks: number;
  dishes_viewed: number;
  cook_it_clicks: number;
  go_eat_it_clicks: number;
}

class SessionTracker {
  private session: SessionData | null = null;

  startSession(): string {
    const session_id = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    this.session = {
      session_id,
      start_time: Date.now(),
      swipes_total: 0,
      right_swipes: 0,
      left_swipes: 0,
      delivery_clicks: 0,
      dishes_viewed: 0,
      cook_it_clicks: 0,
      go_eat_it_clicks: 0,
    };

    return session_id;
  }

  getSessionId(): string | null {
    return this.session?.session_id || null;
  }

  trackDishView() {
    if (this.session) {
      this.session.dishes_viewed++;
    }
  }

  trackSwipe(direction: 'left' | 'right') {
    if (this.session) {
      this.session.swipes_total++;
      if (direction === 'right') {
        this.session.right_swipes++;
      } else {
        this.session.left_swipes++;
      }
    }
  }

  trackDeliveryClick() {
    if (this.session) {
      this.session.delivery_clicks++;
    }
  }

  trackCookIt() {
    if (this.session) {
      this.session.cook_it_clicks++;
    }
  }

  trackGoEatIt() {
    if (this.session) {
      this.session.go_eat_it_clicks++;
    }
  }

  getSessionMetrics() {
    if (!this.session) return null;

    const duration_seconds = Math.floor((Date.now() - this.session.start_time) / 1000);

    return {
      session_id: this.session.session_id,
      duration_seconds,
      swipes_total: this.session.swipes_total,
      right_swipes: this.session.right_swipes,
      left_swipes: this.session.left_swipes,
      delivery_clicks: this.session.delivery_clicks,
      dishes_viewed: this.session.dishes_viewed,
      cook_it_clicks: this.session.cook_it_clicks,
      go_eat_it_clicks: this.session.go_eat_it_clicks,
    };
  }

  endSession() {
    const metrics = this.getSessionMetrics();
    this.session = null;
    return metrics;
  }
}

export const sessionTracker = new SessionTracker();
