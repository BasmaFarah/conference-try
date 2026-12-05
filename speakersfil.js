/* ======================================================================
   Speaker filters (speakers.html)
   Hooks: [data-filter-track], [data-filter-type], [data-filter-search],
          #speaker-list > .speaker-card[data-track][data-type], #speaker-count, #speakers-empty
   ====================================================================== */
const SpeakerFilter = {
  init() {
    this.$list = $('#speaker-list');
    if (!this.$list.length) return;

    this.$chips = $('[data-filter-track]');
    this.$type = $('[data-filter-type]');
    this.$search = $('[data-filter-search]');
    this.$count = $('#speaker-count');
    this.$empty = $('#speakers-empty');
    this.track = 'all';

    this.$chips.on('click.astrotechFilter', (event) => {
      this.track = $(event.currentTarget).attr('data-filter-track');
      this.$chips.each((_, chip) => {
        const isActive = chip === event.currentTarget;
        $(chip).toggleClass('is-active', isActive).attr('aria-pressed', String(isActive));
      });
      this.apply();
    });

    this.$type.on('change.astrotechFilter', () => this.apply());
    this.$search.on('input.astrotechFilter', () => this.apply());
    this.apply();
  },

  apply() {
    const type = this.$type.val() || 'all';
    const query = (this.$search.val() || '').trim().toLowerCase();
    let visible = 0;

    this.$list.children('.speaker-card').each((_, card) => {
      const $card = $(card);
      const matches =
        (this.track === 'all' || $card.attr('data-track') === this.track) &&
        (type === 'all' || $card.attr('data-type') === type) &&
        (!query || $card.text().toLowerCase().includes(query));

      card.hidden = !matches;
      if (matches) visible += 1;
    });

    this.$count.text(`${plural(visible, 'speaker')} shown`);
    this.$empty.prop('hidden', visible > 0);
  }
};