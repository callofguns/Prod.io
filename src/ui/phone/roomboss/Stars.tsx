import { Icon } from '../../components/Icon';

/** One to five pixel stars. */
export function Stars({ n }: { n: number }) {
  return (
    <span class="rb-stars" role="img" aria-label={`${n} of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => <span key={i} class={i <= n ? 'rb-star-on' : ''}><Icon name="star" /></span>)}
    </span>
  );
}
